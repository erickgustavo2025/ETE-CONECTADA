import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { openTestEnvironment } from '../../scripts/test-environment';
import { hashPassword } from '../../src/lib/password';

// EC-142: biblioteca de imagens e vídeos pela tela da secretaria, em 320 px.
const path = '/secretaria/site/midia';
const password = 'BibliotecaFicticia#2026';

async function login(page: Page, base: string, email: string) {
  await page.goto(base + '/login', { waitUntil: 'domcontentloaded' });
  await page.getByLabel('CPF ou e-mail', { exact: true }).fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Entrar no portal' }).click();
  await expect(page).toHaveURL(base + '/');
}

test('a secretaria adiciona, edita, remove e restaura uma foto', async ({
  page,
  browser,
}) => {
  const { db, base, close } = await openTestEnvironment({ http: true });
  const studentContext = await browser.newContext();
  try {
    const secretaryEmail = `secretaria.${randomUUID()}@example.invalid`;
    const studentEmail = `aluno.${randomUUID()}@example.invalid`;
    const passwordHash = await hashPassword(password);
    await db.account.create({
      data: {
        email: secretaryEmail,
        staffName: 'Secretaria fictícia da biblioteca',
        role: 'secretary',
        status: 'active',
        passwordHash,
      },
    });
    await db.student.create({
      data: {
        fullName: 'Estudante fictício',
        birthDate: new Date('2008-01-01'),
        account: {
          create: {
            email: studentEmail,
            role: 'student',
            status: 'active',
            passwordHash,
          },
        },
      },
    });
    const studentPage = await studentContext.newPage();
    await login(studentPage, base, studentEmail);
    expect(
      (
        await studentPage.goto(base + path, { waitUntil: 'domcontentloaded' })
      )?.status(),
    ).toBe(404);

    await login(page, base, secretaryEmail);
    await page.goto(base + '/secretaria/site', {
      waitUntil: 'domcontentloaded',
    });
    await page.getByRole('link', { name: 'Imagens e vídeos do site' }).click();
    await expect(page).toHaveURL(base + path);
    await expect(
      page.getByRole('heading', { name: 'Imagens e vídeos do site' }),
    ).toBeVisible();
    await page.setViewportSize({ width: 320, height: 850 });
    await expect(page.getByText('Nenhum item ainda.')).toBeVisible();

    // Foto maior que 1600 px: o navegador reduz antes de enviar.
    const photo = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 2000;
      canvas.height = 1000;
      const context = canvas.getContext('2d')!;
      context.fillStyle = '#1f5fbf';
      context.fillRect(0, 0, 2000, 1000);
      context.fillStyle = '#f2c230';
      context.fillRect(400, 200, 800, 400);
      return canvas.toDataURL('image/jpeg', 0.9).split(',')[1];
    });
    await page.getByLabel('Arquivo', { exact: true }).setInputFiles({
      name: 'fachada.jpg',
      mimeType: 'image/jpeg',
      buffer: Buffer.from(photo, 'base64'),
    });
    await page.getByLabel('Nome na biblioteca').fill('Fachada fictícia');
    await page
      .getByLabel('Descrição da imagem')
      .fill('Fachada azul com janela amarela');
    await page.getByLabel('Legenda (opcional)').fill('Entrada principal');
    await page.getByLabel(/Pode aparecer no site/).check();
    const [created] = await Promise.all([
      page.waitForResponse(
        (r) =>
          new URL(r.url()).pathname === '/api/secretaria/midia' &&
          r.request().postDataJSON().operation === 'create',
      ),
      page.getByRole('button', { name: 'Adicionar', exact: true }).click(),
    ]);
    expect(created.status()).toBe(200);
    const item = (await created.json()).item;
    expect(item.image).toMatchObject({ width: 1600, height: 800 });
    await expect(page.getByText('Item adicionado à biblioteca.')).toBeVisible();
    const card = page
      .getByRole('list', { name: 'Itens da biblioteca' })
      .getByRole('listitem');
    await expect(card).toHaveCount(1);
    await expect(card.getByText('No site')).toBeVisible();
    await expect(
      card.getByRole('img', { name: 'Fachada azul com janela amarela' }),
    ).toBeVisible();
    // Nada do item vai para a URL; o site recebe o item sem o nome interno.
    expect(new URL(page.url()).search).toBe('');
    const catalogue = await (
      await page.request.get(base + '/api/publico/midia')
    ).json();
    expect(catalogue.items).toHaveLength(1);
    expect(JSON.stringify(catalogue)).not.toContain('Fachada fictícia');

    // Editar a legenda.
    await page.getByRole('button', { name: 'Editar Fachada fictícia' }).click();
    const dialog = page.getByRole('dialog', {
      name: 'Editar Fachada fictícia',
    });
    // Recortes da foto nos lugares do site.
    const crops = dialog.getByRole('region', {
      name: 'Como a foto aparece no site',
    });
    await expect(crops.getByRole('listitem')).toHaveCount(5);
    await expect(crops).toContainText('Retrato do patrono');
    await dialog.getByLabel('Legenda (opcional)').fill('Entrada da escola');
    await dialog.getByRole('button', { name: 'Salvar alterações' }).click();
    await expect(page.getByText('Alterações salvas.')).toBeVisible();
    await expect(card.getByText(/^Versão 2/)).toBeVisible();

    // Remover sai da lista e do site; continua com "Mostrar removidos".
    await page.getByRole('button', { name: 'Editar Fachada fictícia' }).click();
    const remove = dialog.getByRole('button', { name: 'Remover', exact: true });
    const question = page.getByRole('alertdialog', {
      name: 'Remover Fachada fictícia?',
    });
    // Cancelar volta para a edição, sem remover nem fechar a janela de baixo.
    await remove.click();
    await question.getByRole('button', { name: 'Cancelar' }).click();
    await expect(question).toHaveCount(0);
    await expect(remove).toBeFocused();
    await remove.click();
    await question.getByRole('button', { name: 'Remover do site' }).click();
    await expect(page.getByText(/Item removido/)).toBeVisible();
    await expect(page.getByText('Nenhum item ainda.')).toBeVisible();
    expect(
      (await (await page.request.get(base + '/api/publico/midia')).json())
        .items,
    ).toHaveLength(0);
    await page.getByLabel('Mostrar removidos').check();
    await expect(card.getByText('Removido')).toBeVisible();

    // Restaurar a versão 2 pelo histórico.
    await page.getByRole('button', { name: 'Editar Fachada fictícia' }).click();
    await dialog
      .getByRole('button', { name: 'Restaurar a versão 2', exact: true })
      .click();
    await expect(page.getByText('Versão 2 restaurada.')).toBeVisible();
    await expect(card.getByText('No site')).toBeVisible();
    await expect(card.getByText(/^Versão 4/)).toBeVisible();

    // Botões no padrão e sem rolagem lateral em 320 px.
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
    await studentContext.close();
    await close();
  }
});
