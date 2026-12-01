import { createHash, randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { openTestEnvironment } from '../../scripts/test-environment';
import { hashPassword } from '../../src/lib/password';

// EC-148: a secretaria edita um curso, escolhe uma foto liberada na
// biblioteca e publica; o conteúdo público passa a trazer o curso.
const password = 'CursosFicticios#2026';

async function login(page: Page, base: string, email: string) {
  await page.goto(base + '/login', { waitUntil: 'domcontentloaded' });
  await page.getByLabel('CPF ou e-mail', { exact: true }).fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Entrar no portal' }).click();
  await expect(page).toHaveURL(base + '/');
}

test('a secretaria publica cursos das duas modalidades com fotos, símbolo e ementas', async ({
  page,
}) => {
  const { db, base, close } = await openTestEnvironment({ http: true });
  try {
    const email = `secretaria.${randomUUID()}@example.invalid`;
    const secretary = await db.account.create({
      data: {
        email,
        staffName: 'Secretaria fictícia dos cursos',
        role: 'secretary',
        status: 'active',
        passwordHash: await hashPassword(password),
      },
    });
    const bytes = Buffer.concat([
      Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08]),
      Buffer.from([0x00, 0x10, 0x00, 0x20, 0x03]),
      Buffer.alloc(120, 5),
    ]);
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    await db.mediaFile.create({
      data: { sha256, mime: 'image/jpeg', bytes, width: 32, height: 16 },
    });
    const item = (title: string, isPublic: boolean) =>
      db.mediaItem.create({
        data: {
          kind: 'IMAGE',
          requestKey: randomUUID(),
          createdById: secretary.id,
          versions: {
            create: {
              number: 1,
              action: 'CREATE',
              fileSha256: sha256,
              title,
              altText: 'Estudantes em aula prática',
              public: isPublic,
              removed: false,
              createdById: secretary.id,
            },
          },
        },
      });
    const released = await item('Aula de gestão', true);
    const privatePhoto = await item('Foto sem autorização', false);

    await login(page, base, email);
    await page.goto(base + '/secretaria/site', {
      waitUntil: 'domcontentloaded',
    });
    await page.getByRole('link', { name: 'Cursos do site' }).click();
    await expect(page).toHaveURL(base + '/secretaria/site/cursos');
    await page.setViewportSize({ width: 320, height: 850 });
    // A primeira chamada compila as rotas no next dev: espera o carregamento.
    await expect(page.getByText('Carregando os cursos…')).toBeHidden({
      timeout: 30_000,
    });
    const first = page.locator('form > details').first();
    await expect(first.getByLabel('Resumo')).toHaveValue(/Ensino Médio/);
    await first
      .getByLabel('Resumo')
      .fill('Resumo fictício do curso de Administração.');
    // Foto fora do site não pode ser escolhida.
    await expect(
      first.getByRole('checkbox', { name: 'Foto sem autorização' }),
    ).toBeDisabled();
    await first.getByRole('checkbox', { name: 'Aula de gestão' }).check();
    await expect(
      first.getByRole('checkbox', { name: 'Foto 1: Aula de gestão' }),
    ).toBeChecked();
    const symbol = first.getByLabel('Símbolo do curso (opcional)');
    await expect(
      symbol.getByRole('option', { name: 'Foto sem autorização' }),
    ).toHaveCount(0);
    await symbol.selectOption(released.id);
    await first
      .getByLabel('1ª série')
      .fill('Gestão e atendimento\ncontabilidade');
    await first.getByLabel('3ª série').fill('Projeto integrador');
    await first
      .getByLabel('Link HTTPS do documento oficial (opcional)')
      .fill('https://example.invalid/curso.pdf');
    // A prévia usa o cartão do site: texto, foto liberada, símbolo e ementas.
    const coursePreview = first.getByRole('region', {
      name: 'Prévia de Administração no site',
    });
    await expect(coursePreview).toContainText(
      'Resumo fictício do curso de Administração.',
    );
    await expect(
      coursePreview
        .getByRole('list', { name: 'Fotos de Administração' })
        .getByRole('img', { name: 'Estudantes em aula prática' }),
    ).toHaveCount(1);
    await coursePreview.getByText('Ementas e documento oficial').click();
    await expect(coursePreview).toContainText('Projeto integrador');
    await expect(
      coursePreview.getByRole('link', { name: 'Abrir documento oficial' }),
    ).toHaveAttribute('href', 'https://example.invalid/curso.pdf');
    await page
      .locator('summary')
      .getByText('Enfermagem', { exact: true })
      .click();
    const nursing = page
      .locator('form > details')
      .filter({ hasText: 'Enfermagem' })
      .last();
    await nursing
      .getByLabel('Módulo 1', { exact: true })
      .fill('Anatomia fictícia');
    await nursing
      .getByLabel('Módulo 4', { exact: true })
      .fill('Prática fictícia');
    await nursing
      .getByLabel('Símbolo do curso (opcional)')
      .selectOption(released.id);
    const publish = page.getByRole('button', { name: 'Publicar no site' });
    await expect(publish).toBeDisabled();
    await page.getByRole('button', { name: 'Salvar rascunho' }).click();
    await expect(page.getByText(/Rascunho salvo/)).toBeVisible();
    await publish.click();
    await expect(page.getByText(/^Publicado/)).toBeVisible();

    const published = await (
      await page.request.get(base + '/api/publico/conteudo')
    ).json();
    expect(published.content.cursos['integrado-administracao']).toMatchObject({
      resumo: 'Resumo fictício do curso de Administração.',
      fotos: [released.id],
      simboloMediaId: released.id,
      ementas: [
        'Gestão e atendimento\ncontabilidade',
        '',
        'Projeto integrador',
      ],
      documentoUrl: 'https://example.invalid/curso.pdf',
    });
    const slug = 'subsequente-enfermagem';
    expect(published.content.cursos[slug]).toMatchObject({
      simboloMediaId: released.id,
      ementas: ['Anatomia fictícia', '', '', 'Prática fictícia'],
    });
    const api = base + '/api/secretaria/site';
    const read = await page.request.post(api, {
      headers: { Origin: base },
      data: { operation: 'read' },
    });
    const { draft } = await read.json();
    for (const change of [
      { simboloMediaId: privatePhoto.id },
      { documentoUrl: 'http://example.invalid/curso.pdf' },
      { ementas: ['1', '2', '3', '4', '5'] },
    ]) {
      const response = await page.request.post(api, {
        headers: { Origin: base },
        data: {
          operation: 'save',
          revision: draft.revision,
          content: {
            ...draft.content,
            cursos: {
              ...draft.content.cursos,
              [slug]: { ...draft.content.cursos[slug], ...change },
            },
          },
        },
      });
      expect(response.status()).toBe(422);
    }
    expect(new URL(page.url()).search).toBe('');
    const buttons = page.locator('main button:visible');
    for (let i = 0; i < (await buttons.count()); i++) {
      const button = buttons.nth(i);
      await expect(button).toHaveClass(/ete-button/);
      expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  } finally {
    await close();
  }
});
