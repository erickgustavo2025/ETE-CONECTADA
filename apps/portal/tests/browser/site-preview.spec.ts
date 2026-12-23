import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { openTestEnvironment } from '../../scripts/test-environment';
import { openTestSite } from '../../scripts/test-site-server';
import { hashPassword } from '../../src/lib/password';

// EC-161: a Secretaria abre o site inteiro com o rascunho salvo, numa prévia
// privada. Confere o rascunho fora do site publicado, a foto da biblioteca e
// o link de um espaço dentro da prévia, o visitante, o aluno, "Sair da
// prévia" e a prévia encerrada junto com a sessão no portal.
const password = 'PreviaSite#2026';

async function login(page: Page, base: string, email: string) {
  await page.goto(base + '/login', { waitUntil: 'domcontentloaded' });
  await page.getByLabel('CPF ou e-mail', { exact: true }).fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Entrar no portal' }).click();
  await expect(page).toHaveURL(base + '/', { timeout: 30_000 });
}

test('a secretaria abre o rascunho do site numa prévia privada', async ({
  page,
  browser,
}) => {
  test.setTimeout(240_000);
  const env = await openTestEnvironment({ http: true });
  const site = await openTestSite(env.base);
  const visitor = await browser.newContext();
  const student = await browser.newContext();
  try {
    const secretaryEmail = `secretaria.${randomUUID()}@example.invalid`;
    const studentEmail = `aluno.${randomUUID()}@example.invalid`;
    const passwordHash = await hashPassword(password);
    await env.db.account.create({
      data: {
        email: secretaryEmail,
        staffName: 'Secretaria fictícia da prévia',
        role: 'secretary',
        status: 'active',
        passwordHash,
      },
    });
    await env.db.account.create({
      data: {
        email: studentEmail,
        role: 'student',
        status: 'active',
        passwordHash,
        student: {
          create: {
            fullName: 'Estudante fictício da prévia',
            birthDate: new Date('2008-01-01'),
          },
        },
      },
    });
    await login(page, env.base, secretaryEmail);

    // Foto liberada na biblioteca, para o retrato do patrono no rascunho.
    const imageBase64 = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 64;
      const context = canvas.getContext('2d')!;
      context.fillStyle = '#1f5fbf';
      context.fillRect(0, 0, 64, 64);
      return canvas.toDataURL('image/png').split(',')[1];
    });
    const created = await page.request.post(
      env.base + '/api/secretaria/midia',
      {
        headers: { Origin: env.base },
        data: {
          operation: 'create',
          kind: 'IMAGE',
          requestKey: randomUUID(),
          title: 'Retrato fictício da prévia',
          altText: 'Retrato fictício usado só na prévia',
          caption: null,
          credit: null,
          public: true,
          imageBase64,
        },
      },
    );
    expect(created.status()).toBe(200);
    const portrait = (await created.json()).item;

    await page.goto(env.base + '/secretaria/site', {
      waitUntil: 'domcontentloaded',
    });
    await expect(
      page.getByRole('heading', { name: 'Nome e história' }),
    ).toBeVisible({ timeout: 30_000 });
    await page.getByLabel('Nome da escola').fill('Escola fictícia da prévia');
    await page.getByText('Retrato do patrono', { exact: true }).click();
    const portraits = page.getByLabel('Foto da biblioteca');
    await expect(portraits).toBeEnabled();
    await portraits.selectOption(portrait.id);

    // "Salvar e abrir prévia" salva o rascunho e abre uma aba nova.
    const passResponse = page.waitForResponse(
      (response) =>
        response.url().endsWith('/api/secretaria/site/previa') &&
        response.request().method() === 'POST',
    );
    let [tab] = await Promise.all([
      page.context().waitForEvent('page'),
      page.getByRole('button', { name: 'Salvar e abrir prévia' }).click(),
    ]);
    const answer = await passResponse;
    expect(answer.status()).toBe(200);
    const { pass, url } = await answer.json();
    expect(url).toMatch(new RegExp(`/previa/entrar#${pass}$`));
    await expect(page.getByText('Prévia aberta em outra aba.')).toBeVisible();
    // O portal de teste não sabe o endereço do site de teste: leva a aba ao
    // site de teste com o mesmo passe.
    await tab.goto(`${site.base}/previa/entrar#${pass}`);
    await expect(tab).toHaveURL(site.base + '/previa', { timeout: 60_000 });
    let bar = tab.getByRole('region', { name: 'Prévia do site' });
    await expect(bar).toContainText('Prévia do rascunho salvo');
    await expect(tab.locator('#intro-title')).toBeVisible();
    const heroOf = (target: Page) =>
      target.locator('section[aria-labelledby="intro-title"]');
    await expect(
      heroOf(tab).getByText('ESCOLA FICTÍCIA DA PRÉVIA', { exact: true }),
    ).toBeVisible();
    // Foto da biblioteca no rascunho chega pela rota pública do site.
    const portraitImage = tab.getByRole('img', {
      name: 'Foto do Advogado José David Gil Rodrigues',
    });
    await expect(portraitImage).toHaveAttribute('src', /^\/midia\//);
    await expect
      .poll(
        () =>
          portraitImage.evaluate((img: HTMLImageElement) => img.naturalWidth),
        { timeout: 30_000 },
      )
      .toBe(64);

    // O site publicado continua igual.
    const published = await visitor.newPage();
    await published.goto(site.base + '/');
    await expect(published.locator('#intro-title')).toBeVisible({
      timeout: 60_000,
    });
    await expect(
      heroOf(published).getByText('ESCOLA FICTÍCIA DA PRÉVIA', { exact: true }),
    ).toHaveCount(0);

    // Os espaços continuam dentro da prévia.
    await tab.locator('#estrutura').getByRole('link').first().click();
    await expect(tab).toHaveURL(/\/previa\/estrutura\/[a-z0-9-]+$/);
    await expect(bar).toBeVisible();
    await expect(tab.getByRole('heading', { level: 1 })).toBeVisible();

    // Visitante sem passe: só o aviso.
    await published.goto(site.base + '/previa');
    await expect(
      published.getByRole('heading', { name: 'Prévia só para a Secretaria' }),
    ).toBeVisible();
    await expect(
      heroOf(published).getByText('ESCOLA FICTÍCIA DA PRÉVIA', { exact: true }),
    ).toHaveCount(0);
    // Passe inventado não vira cookie.
    await published.goto(`${site.base}/previa/entrar#${'0'.repeat(64)}.1.x`);
    await expect(
      published.getByRole('heading', {
        name: 'Não foi possível abrir a prévia',
      }),
    ).toBeVisible();

    // Aluno não pede passe.
    const pupil = await student.newPage();
    await login(pupil, env.base, studentEmail);
    const denied = await pupil.request.post(
      env.base + '/api/secretaria/site/previa',
      { headers: { Origin: env.base } },
    );
    expect(denied.status()).toBe(403);

    // "Sair da prévia" apaga o cookie e fecha a aba que o portal abriu; o
    // mesmo passe ainda abre de novo.
    await Promise.all([
      tab.waitForEvent('close'),
      tab.getByRole('button', { name: 'Sair da prévia' }).click(),
    ]);
    // Aba aberta à mão não pode ser fechada pela página: ela vai ao editor.
    tab = await page.context().newPage();
    bar = tab.getByRole('region', { name: 'Prévia do site' });
    await tab.goto(`${site.base}/previa/entrar#${pass}`);
    await expect(tab).toHaveURL(site.base + '/previa');
    await Promise.all([
      tab.waitForURL(env.base + '/secretaria/site'),
      tab.getByRole('button', { name: 'Sair da prévia' }).click(),
    ]);
    await tab.goto(site.base + '/previa');
    await expect(
      tab.getByRole('heading', { name: 'Prévia só para a Secretaria' }),
    ).toBeVisible();
    await tab.goto(`${site.base}/previa/entrar#${pass}`);
    await expect(tab).toHaveURL(site.base + '/previa');
    await expect(bar).toBeVisible();

    // Sair do portal encerra a prévia.
    const logout = await page.request.post(env.base + '/api/logout', {
      headers: { Origin: env.base },
    });
    expect(logout.status()).toBe(200);
    await tab.reload();
    await expect(
      tab.getByRole('heading', { name: 'A prévia expirou' }),
    ).toBeVisible();
    await expect(
      heroOf(tab).getByText('ESCOLA FICTÍCIA DA PRÉVIA', { exact: true }),
    ).toHaveCount(0);

    // Sem rolagem lateral no celular, com a faixa da prévia.
    await tab.setViewportSize({ width: 320, height: 800 });
    expect(
      await tab.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  } finally {
    await visitor.close();
    await student.close();
    await site.close();
    await env.close();
  }
});
