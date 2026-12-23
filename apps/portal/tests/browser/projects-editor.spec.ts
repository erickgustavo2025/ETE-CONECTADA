import { createHash, randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { openTestEnvironment } from '../../scripts/test-environment';
import { hashPassword } from '../../src/lib/password';
import { answerWithKeyboard } from './confirm';

// EC-150: a secretaria cria um projeto com foto liberada, tira outro do
// site e publica; o conteúdo público passa a trazer a lista nova.
const password = 'ProjetosFicticios#2026';

async function login(page: Page, base: string, email: string) {
  await page.goto(base + '/login', { waitUntil: 'domcontentloaded' });
  await page.getByLabel('CPF ou e-mail', { exact: true }).fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Entrar no portal' }).click();
  await expect(page).toHaveURL(base + '/');
}

test('a secretaria cria, oculta e publica projetos com foto da biblioteca', async ({
  page,
}) => {
  const { db, base, close } = await openTestEnvironment({ http: true });
  try {
    const email = `secretaria.${randomUUID()}@example.invalid`;
    const secretary = await db.account.create({
      data: {
        email,
        staffName: 'Secretaria fictícia dos projetos',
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
    await item('Foto sem autorização', false);

    await login(page, base, email);
    await page.goto(base + '/secretaria/site', {
      waitUntil: 'domcontentloaded',
    });
    await page.getByRole('link', { name: 'Projetos do site' }).click();
    await expect(page).toHaveURL(base + '/secretaria/site/projetos');
    // A primeira chamada compila as rotas no next dev: espera o carregamento.
    await expect(page.getByText('Carregando os projetos…')).toBeHidden({
      timeout: 30_000,
    });
    await page.setViewportSize({ width: 320, height: 850 });
    await expect(page.locator('form > details')).toHaveCount(3);

    // Projeto novo começa fora do site e aberto para edição.
    await page.getByRole('button', { name: 'Adicionar projeto' }).click();
    const added = page.locator('form > details').last();
    await expect(added).toHaveAttribute('open', '');
    await added.getByLabel('Título').fill('Feira fictícia de saúde');
    await added
      .getByLabel('Modalidade', { exact: true })
      .selectOption('SUBSEQUENTE');
    await added.getByLabel('Cursos envolvidos').fill('Enfermagem');
    await added.getByLabel('Resumo').fill('Resumo fictício da feira.');
    await expect(
      added.getByRole('checkbox', { name: 'Foto sem autorização' }),
    ).toBeDisabled();
    await added.getByRole('checkbox', { name: 'Aula de gestão' }).check();
    // A prévia usa o cartão do site e avisa enquanto o projeto está fora dele.
    const projectPreview = added.getByRole('region', {
      name: 'Prévia de Feira fictícia de saúde no site',
    });
    await expect(projectPreview).toContainText('fora do site');
    await expect(projectPreview).toContainText('Resumo fictício da feira.');
    await expect(
      projectPreview
        .getByRole('list', { name: 'Fotos de Feira fictícia de saúde' })
        .getByRole('img'),
    ).toHaveCount(1);
    await added.getByLabel(/Mostrar no site/).check();
    await expect(projectPreview).not.toContainText('fora do site');

    // O primeiro projeto sai do site.
    const first = page.locator('form > details').first();
    await first.locator('summary').click();
    await first.getByLabel(/Mostrar no site/).uncheck();

    const publish = page.getByRole('button', { name: 'Publicar no site' });
    await expect(publish).toBeDisabled();
    await page.getByRole('button', { name: 'Salvar rascunho' }).click();
    await expect(page.getByText(/Rascunho salvo/)).toBeVisible();
    await publish.click();
    await expect(page.getByText(/^Publicado/)).toBeVisible();

    const published = await (
      await page.request.get(base + '/api/publico/conteudo')
    ).json();
    const list = published.content.projetos;
    expect(list).toHaveLength(4);
    expect(list[0].visivel).toBe(false);
    expect(list[3]).toMatchObject({
      titulo: 'Feira fictícia de saúde',
      modalidade: 'SUBSEQUENTE',
      fotos: [released.id],
      visivel: true,
    });
    expect(new URL(page.url()).search).toBe('');

    // Apagar só vale depois de confirmar; Esc mantém o projeto na lista.
    const remove = added.getByRole('button', { name: 'Apagar projeto' });
    await added.locator('summary').first().click();
    await answerWithKeyboard(page, remove, false);
    await expect(page.locator('form > details')).toHaveCount(4);
    await expect(remove).toBeFocused();
    await answerWithKeyboard(page, remove, true);
    await expect(page.locator('form > details')).toHaveCount(3);
    await expect(page.getByText('Feira fictícia de saúde')).toHaveCount(0);

    // Outra aba salvou antes: recarregar avisa que a edição será perdida.
    const api = base + '/api/secretaria/site';
    const request = (data: object) =>
      page.request.post(api, { headers: { Origin: base }, data });
    const { draft } = await (await request({ operation: 'read' })).json();
    const elsewhere = await request({
      operation: 'save',
      revision: draft.revision,
      content: { ...draft.content, schoolName: 'Escola de outra aba' },
    });
    expect(elsewhere.ok()).toBe(true);
    await page.getByRole('button', { name: 'Salvar rascunho' }).click();
    await answerWithKeyboard(
      page,
      page.getByRole('button', { name: 'Recarregar projetos' }),
      true,
    );
    await expect(page.locator('form > details')).toHaveCount(4);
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
