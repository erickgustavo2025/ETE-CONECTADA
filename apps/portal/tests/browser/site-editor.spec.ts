import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { openTestEnvironment } from '../../scripts/test-environment';
import { hashPassword } from '../../src/lib/password';
import { answerWithKeyboard } from './confirm';

const path = '/secretaria/site';
const password = 'EditorFicticio#2026';

async function login(page: Page, base: string, email: string) {
  await page.goto(base + '/login', { waitUntil: 'domcontentloaded' });
  await page.getByLabel('CPF ou e-mail', { exact: true }).fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Entrar no portal' }).click();
  await expect(page).toHaveURL(base + '/');
}

test('a secretaria salva, publica e restaura conteúdo em tela pequena', async ({
  page,
  browser,
}) => {
  const storage = await mkdtemp(join(tmpdir(), 'ete-site-editor-media-'));
  const previousStorage = process.env.MEDIA_STORAGE_DIR;
  const cleanStorage = async () => {
    if (previousStorage === undefined) delete process.env.MEDIA_STORAGE_DIR;
    else process.env.MEDIA_STORAGE_DIR = previousStorage;
    await rm(storage, { recursive: true, force: true });
  };
  process.env.MEDIA_STORAGE_DIR = storage;
  const { db, base, close } = await openTestEnvironment({ http: true }).catch(
    async (error) => {
      await cleanStorage();
      throw error;
    },
  );
  const studentContext = await browser.newContext();
  try {
    const secretaryEmail = `secretaria.${randomUUID()}@example.invalid`;
    const studentEmail = `aluno.${randomUUID()}@example.invalid`;
    const passwordHash = await hashPassword(password);
    await db.account.create({
      data: {
        email: secretaryEmail,
        staffName: 'Secretaria fictícia',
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
    await page.goto(base + path, { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(base + '/login');
    const studentPage = await studentContext.newPage();
    await login(studentPage, base, studentEmail);
    expect(
      (
        await studentPage.goto(base + path, { waitUntil: 'domcontentloaded' })
      )?.status(),
    ).toBe(404);

    await login(page, base, secretaryEmail);
    const editorLoaded = page.waitForResponse(
      (response) =>
        response.url() === base + '/api/secretaria/site' &&
        response.request().method() === 'POST',
    );
    await page
      .getByRole('navigation', { name: 'Áreas da secretaria' })
      .getByRole('link', { name: 'Site', exact: true })
      .click();
    await expect(page).toHaveURL(base + path);
    expect((await editorLoaded).status()).toBe(200);
    await expect(
      page.getByRole('heading', { name: 'Nome e história' }),
    ).toBeVisible();
    await page.route('https://tile.openstreetmap.org/**', (route) =>
      route.fulfill({
        contentType: 'image/png',
        body: Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWioAAAAASUVORK5CYII=',
          'base64',
        ),
      }),
    );
    await page.route('**/api/secretaria/site/localizacao', (route) => {
      expect(route.request().postDataJSON()).toEqual({
        query: 'Escola fictícia Recife',
      });
      return route.fulfill({
        json: {
          available: true,
          results: [
            {
              label: 'Resultado fictício em Recife',
              latitude: '-8.05',
              longitude: '-34.9',
            },
          ],
        },
      });
    });
    await page.getByRole('button', { name: 'Escolher ponto no mapa' }).click();
    await page
      .getByLabel('Endereço ou nome do local')
      .fill('Escola fictícia Recife');
    await page.getByRole('button', { name: 'Pesquisar endereço' }).click();
    await page
      .getByRole('button', { name: 'Resultado fictício em Recife' })
      .click();
    await page
      .getByRole('button', { name: 'Confirmar ponto no rascunho' })
      .click();
    await page.getByText('Coordenadas avançadas').click();
    await expect(page.getByLabel('Latitude', { exact: true })).toHaveValue(
      '-8.05',
    );
    await expect(page.getByLabel('Longitude', { exact: true })).toHaveValue(
      '-34.9',
    );
    await page.getByText('Coordenadas avançadas').click();
    await page.setViewportSize({ width: 320, height: 850 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);

    const name = page.getByLabel('Nome da escola');
    const preview = page.getByRole('region', { name: 'Prévia' });
    const save = page.getByRole('button', { name: 'Salvar rascunho' });
    const publish = page.getByRole('button', { name: 'Publicar no site' });
    // Em 320 px o formulário e a prévia se alternam.
    const viewSwitch = page.getByRole('group', { name: 'Mostrar no celular' });
    const previewButton = viewSwitch.getByRole('button', {
      name: 'Prévia',
      exact: true,
    });
    const showPreview = () => previewButton.click();
    const showEditor = () =>
      viewSwitch.getByRole('button', { name: 'Editar', exact: true }).click();
    const publicContent = () =>
      page.request.get(base + '/api/publico/conteudo');

    const image = async (title: string, color: string, authorized: boolean) => {
      const imageBase64 = await page.evaluate((fill) => {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 24;
        const context = canvas.getContext('2d')!;
        context.fillStyle = fill;
        context.fillRect(0, 0, 24, 24);
        return canvas.toDataURL('image/png').split(',')[1];
      }, color);
      const response = await page.request.post(base + '/api/secretaria/midia', {
        headers: { Origin: base },
        data: {
          operation: 'create',
          kind: 'IMAGE',
          requestKey: randomUUID(),
          title,
          altText: 'Imagem inteiramente fictícia',
          caption: null,
          credit: null,
          public: authorized,
          imageBase64,
        },
      });
      expect(response.status()).toBe(200);
      return (await response.json()).item;
    };
    const firstPortrait = await image('Foto fictícia um', 'blue', true);
    const secondPortrait = await image('Foto fictícia dois', 'red', true);
    const privatePortrait = await image('Imagem reservada', 'green', false);
    await page.getByText('Retrato do patrono', { exact: true }).click();
    const portraits = page.getByLabel('Foto da biblioteca');
    await expect(portraits).toBeEnabled();
    await expect(
      portraits.getByRole('option', { name: 'Imagem reservada' }),
    ).toHaveCount(0);
    await portraits.selectOption(firstPortrait.id);
    const thumbnail = page.locator(
      `img[src="/api/secretaria/midia/${firstPortrait.versionId}"]`,
    );
    await expect
      .poll(() =>
        thumbnail.evaluate((img: HTMLImageElement) => img.naturalWidth),
      )
      .toBe(24);
    await page.getByText('Mídias e marcas do site', { exact: true }).click();
    await page
      .getByRole('button', { name: 'Atualizar mídias da identidade' })
      .click();
    const logo = page.getByLabel('Logotipo do site', { exact: true });
    await expect(logo).toBeEnabled();
    await expect(
      logo.getByRole('option', { name: 'Imagem reservada' }),
    ).toHaveCount(0);
    await logo.selectOption(firstPortrait.id);
    await expect(
      page
        .getByLabel('Vídeo de fundo da abertura')
        .getByRole('option', { name: 'Foto fictícia um' }),
    ).toHaveCount(0);
    await expect(previewButton).toHaveAttribute('aria-pressed', 'false');
    await expect(preview).toBeHidden();
    await showPreview();
    await expect(previewButton).toHaveAttribute('aria-pressed', 'true');
    await expect(name).toBeHidden();
    await expect(publish).toBeDisabled();
    await showEditor();
    await name.fill('Escola fictícia versão um');
    const opening = page.getByRole('group', { name: 'Abertura do site' });
    await opening
      .getByLabel('Primeira linha do título')
      .fill('Abertura fictícia');
    await opening.getByLabel('Botão de cursos').fill('Ver cursos técnicos');
    await showPreview();
    await expect(
      preview.getByRole('region', { name: 'Prévia da abertura' }),
    ).toContainText('Abertura fictícia');
    await showEditor();

    await page.getByRole('button', { name: 'Adicionar parágrafo' }).click();
    await expect(page.getByLabel('Parágrafo 4')).toBeVisible();
    await page.getByRole('button', { name: 'Remover parágrafo 4' }).click();
    await expect(page.getByLabel('Parágrafo 4')).toHaveCount(0);
    await page.getByLabel('Biografia').fill('Biografia fictícia.');
    await page
      .getByLabel('Texto alternativo do retrato')
      .fill('Retrato fictício');
    await page.getByLabel('Legenda do retrato').fill('Legenda fictícia');
    await page.getByRole('button', { name: 'Adicionar marco' }).click();
    const entry = page.getByRole('group', { name: 'Marco 5' });
    await entry.getByLabel('Data ou período').fill('29/11/2026');
    await entry.getByLabel('Título').fill('Marco fictício');
    await entry.getByLabel('Texto', { exact: true }).fill('Texto de teste.');
    await page.getByRole('button', { name: 'Subir marco 5' }).press('Enter');
    await expect(
      page.getByRole('button', { name: 'Subir marco 4' }),
    ).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(
      page.getByRole('button', { name: 'Subir marco 3' }),
    ).toBeFocused();
    await page.getByRole('button', { name: 'Descer marco 3' }).press('Enter');
    await page
      .getByRole('link', { name: 'Ver prévia da linha do tempo' })
      .click();
    // O link troca para a prévia sozinho.
    await expect(previewButton).toHaveAttribute('aria-pressed', 'true');
    const timelinePreview = preview.getByRole('region', {
      name: 'Linha do tempo no site',
    });
    await expect(timelinePreview.getByRole('listitem').nth(3)).toContainText(
      'Marco fictício',
    );
    await expect(timelinePreview.getByRole('listitem').nth(4)).toContainText(
      'Cinco cursos',
    );
    await expect(timelinePreview).toContainText('29/11/2026');
    await page
      .getByRole('link', { name: 'Voltar à edição da linha do tempo' })
      .click();
    await expect(
      page.getByRole('group', { name: 'Marco 4' }).getByLabel('Título'),
    ).toHaveValue('Marco fictício');
    await answerWithKeyboard(
      page,
      page.getByRole('link', { name: 'Cursos do site' }),
      false,
    );
    await expect(page).toHaveURL(new RegExp(path + '#editor-timeline$'));
    await expect(page.getByText('Alterações por salvar')).toBeVisible();
    // O link do cabeçalho recarrega a página inteira; também pergunta antes.
    await answerWithKeyboard(
      page,
      page.getByRole('link', { name: 'Página inicial', exact: true }),
      false,
    );
    await expect(page).toHaveURL(new RegExp(path + '#editor-timeline$'));
    await expect(page.getByText('Alterações por salvar')).toBeVisible();
    await showPreview();
    await expect(preview.getByText('Escola fictícia versão um')).toBeVisible();
    await showEditor();
    const location = page.getByRole('group', {
      name: 'Localização, contatos e rodapé',
    });
    await location
      .getByLabel('Endereço', { exact: true })
      .fill('Rua Fictícia, 10');
    await location
      .getByLabel('Horário de atendimento')
      .fill('Segunda a sexta, das 8h às 17h');
    await location
      .getByLabel('E-mail', { exact: true })
      .fill('contato@example.invalid');
    await location.getByLabel('Texto do rodapé').fill('Rodapé fictício');
    await location.getByText('Foto da localização', { exact: true }).click();
    const locationPhoto = location.getByLabel(
      'Foto da localização na biblioteca',
    );
    await expect(locationPhoto).toBeEnabled();
    await expect(
      locationPhoto.getByRole('option', { name: 'Imagem reservada' }),
    ).toHaveCount(0);
    await locationPhoto.selectOption(secondPortrait.id);
    await expect(
      location.locator(
        `img[src="/api/secretaria/midia/${secondPortrait.versionId}"]`,
      ),
    ).toBeVisible();
    await showPreview();
    await expect(preview.getByText('contato@example.invalid')).toBeVisible();
    await showEditor();
    const spaces = page.getByRole('group', { name: 'Espaços da escola' });
    await spaces
      .getByLabel('Espaço a editar')
      .selectOption({ label: 'Espaço Cria' });
    await spaces.getByLabel('Título do espaço').fill('Laboratório fictício');
    await spaces.getByLabel('Capacidade em pessoas (opcional)').fill('24');
    await spaces
      .getByLabel('Equipamentos e destaques')
      .fill('12 computadores\n\nProjetor');
    const videoBytes = await readFile(
      new URL('../../../site/public/video/drone-480.mp4', import.meta.url),
    );
    const uploaded = await page.request.post(
      base + '/api/secretaria/midia/video',
      {
        headers: { Origin: base, 'Content-Type': 'video/mp4' },
        data: videoBytes,
      },
    );
    expect(uploaded.status()).toBe(200);
    const clip = await page.request.post(base + '/api/secretaria/midia', {
      headers: { Origin: base },
      data: {
        operation: 'create',
        kind: 'VIDEO',
        requestKey: randomUUID(),
        title: 'Teste de filme do laboratório',
        altText: 'Vídeo fictício do laboratório',
        caption: null,
        credit: null,
        public: true,
        videoFile: (await uploaded.json()).videoFile,
      },
    });
    expect(clip.status()).toBe(200);
    const clipId = (await clip.json()).item.id;
    await spaces
      .getByText('Capa, fotos e vídeo do espaço', { exact: true })
      .click();
    const cover = spaces.getByLabel('Imagem de capa do espaço');
    await expect(cover).toBeEnabled();
    await cover.selectOption(firstPortrait.id);
    await spaces
      .getByRole('checkbox', { name: 'Foto fictícia um', exact: true })
      .check();
    await spaces
      .getByRole('checkbox', { name: 'Foto fictícia dois', exact: true })
      .check();
    const order = spaces.getByRole('list', { name: 'Ordem das fotos no site' });
    await order.getByRole('button', { name: /Subir foto 2/ }).click();
    await expect(order.getByRole('listitem').first()).toContainText(
      'Foto fictícia dois',
    );
    await spaces.getByLabel('Vídeo do espaço').selectOption(clipId);
    const spacePreview = preview.getByRole('region', {
      name: 'Prévia do espaço',
    });
    await showPreview();
    await expect(
      spacePreview.getByText('Capacidade para 24 pessoas'),
    ).toBeVisible();
    await showEditor();
    await save.click();
    await expect(page.getByRole('status')).toHaveText('Rascunho salvo.');
    expect((await publicContent()).status()).toBe(204);
    await showPreview();
    await answerWithKeyboard(page, publish, true);
    await expect(page.getByRole('status')).toHaveText(
      'Conteúdo publicado no site.',
    );
    expect((await (await publicContent()).json()).content.schoolName).toBe(
      'Escola fictícia versão um',
    );
    expect(
      (await (await publicContent()).json()).content.contact,
    ).toMatchObject({
      latitude: '-8.05',
      longitude: '-34.9',
    });

    await showEditor();
    await name.fill('Escola fictícia versão dois');
    await portraits.selectOption(secondPortrait.id);
    await logo.selectOption(secondPortrait.id);
    await spaces.getByLabel('Mostrar o espaço no site').uncheck();
    await showPreview();
    await expect(spacePreview.getByText('Oculto no site')).toBeVisible();
    await showEditor();
    await opening.getByLabel('Primeira linha do título').fill('Outra abertura');
    await location.getByLabel('Texto do rodapé').fill('Segundo rodapé');
    await locationPhoto.selectOption('');
    await page.getByRole('button', { name: 'Remover marco 4' }).click();
    await save.click();
    await showPreview();
    await expect(publish).toBeEnabled();
    await answerWithKeyboard(page, publish, true);
    await expect(preview.getByText('Versão 2 no site')).toBeVisible();
    expect((await (await publicContent()).json()).content.portraitMediaId).toBe(
      secondPortrait.id,
    );
    expect(
      (await (await publicContent()).json()).content.spaces['espaco-cria']
        .visivel,
    ).toBe(false);
    await answerWithKeyboard(
      page,
      page.getByRole('button', { name: 'Restaurar versão 1', exact: true }),
      true,
    );
    await expect(page.getByRole('status')).toHaveText(
      'Versão restaurada e publicada.',
    );
    expect(await (await publicContent()).json()).toMatchObject({
      version: 3,
      content: {
        schoolName: 'Escola fictícia versão um',
        portraitMediaId: firstPortrait.id,
        identityMedia: { siteLogo: firstPortrait.id },
        spaces: {
          'espaco-cria': {
            nome: 'Laboratório fictício',
            capacidade: '24',
            visivel: true,
            destaques: ['12 computadores', 'Projetor'],
            midia: {
              capa: firstPortrait.id,
              fotos: [secondPortrait.id, firstPortrait.id],
              video: clipId,
            },
          },
        },
        hero: {
          headline: 'Abertura fictícia',
          coursesLabel: 'Ver cursos técnicos',
        },
        contact: {
          address: 'Rua Fictícia, 10',
          email: 'contato@example.invalid',
          footer: 'Rodapé fictício',
          photoMediaId: secondPortrait.id,
        },
      },
    });

    expect((await (await publicContent()).json()).content).toMatchObject({
      patron: {
        biography: 'Biografia fictícia.',
        alt: 'Retrato fictício',
        caption: 'Legenda fictícia',
      },
      timeline: expect.arrayContaining([
        {
          date: '29/11/2026',
          title: 'Marco fictício',
          description: 'Texto de teste.',
        },
      ]),
    });

    const api = base + '/api/secretaria/site';
    const read = await page.request.post(api, {
      headers: { Origin: base },
      data: { operation: 'read' },
    });
    const { draft } = await read.json();
    const invalidPortrait = await page.request.post(api, {
      headers: { Origin: base },
      data: {
        operation: 'save',
        revision: draft.revision,
        content: { ...draft.content, portraitMediaId: privatePortrait.id },
      },
    });
    expect(invalidPortrait.status()).toBe(422);
    const wrongMediaType = await page.request.post(api, {
      headers: { Origin: base },
      data: {
        operation: 'save',
        revision: draft.revision,
        content: {
          ...draft.content,
          identityMedia: { video: firstPortrait.id },
        },
      },
    });
    expect(wrongMediaType.status()).toBe(422);
    const invalidLocationPhoto = await page.request.post(api, {
      headers: { Origin: base },
      data: {
        operation: 'save',
        revision: draft.revision,
        content: {
          ...draft.content,
          contact: {
            ...draft.content.contact,
            photoMediaId: privatePortrait.id,
          },
        },
      },
    });
    expect(invalidLocationPhoto.status()).toBe(422);
    const savedByAnotherTab = await page.request.post(api, {
      headers: { Origin: base },
      data: {
        operation: 'save',
        revision: draft.revision,
        content: { ...draft.content, schoolName: 'Escola fictícia atualizada' },
      },
    });
    expect(savedByAnotherTab.ok()).toBe(true);
    await showEditor();
    await name.fill('Edição local ainda não salva');
    await save.click();
    await expect(
      page
        .getByRole('region', { name: 'Personalização do site' })
        .getByRole('alert'),
    ).toContainText('Outra pessoa alterou');
    await expect(name).toHaveValue('Edição local ainda não salva');
    await answerWithKeyboard(
      page,
      page.getByRole('button', { name: 'Recarregar conteúdo' }),
      true,
    );
    await expect(name).toHaveValue('Escola fictícia atualizada');
    await page.getByText('Manutenção do site público', { exact: true }).click();
    const maintenance = page.getByRole('checkbox', {
      name: 'Mostrar aviso de manutenção no site',
    });
    await maintenance.check();
    await page.getByLabel('Aviso público').fill('Aviso fictício do site.');
    const apply = page.getByRole('button', { name: 'Aplicar manutenção' });
    await answerWithKeyboard(page, apply, true);
    await expect(page.getByText('O site está em manutenção.')).toBeVisible();
    await expect(name).toHaveValue('Escola fictícia atualizada');
    const publicStatus = () =>
      page.request.get(base + '/api/publico/manutencao');
    expect(await (await publicStatus()).json()).toEqual({
      enabled: true,
      message: 'Aviso fictício do site.',
    });
    await maintenance.uncheck();
    await answerWithKeyboard(page, apply, true);
    await expect(page.getByText('O site está disponível.')).toBeVisible();
    expect(await (await publicStatus()).json()).toEqual({
      enabled: false,
      message: '',
    });
    expect((await (await publicContent()).json()).version).toBe(3);
    await page.getByText('Histórico de manutenção', { exact: true }).click();
    await expect(
      page.getByText(/Ativada · Aviso fictício do site/),
    ).toBeVisible();

    // Confirmar a saída navega de verdade, sem o aviso do navegador por cima:
    // primeiro pela navegação interna, depois pelo link que recarrega tudo.
    const nativeDialogs: string[] = [];
    page.on('dialog', (dialog) => {
      nativeDialogs.push(dialog.type());
      void dialog.dismiss();
    });
    await name.fill('Edição que será descartada');
    await answerWithKeyboard(
      page,
      page.getByRole('link', { name: 'Cursos do site' }),
      true,
    );
    await expect(page).toHaveURL(base + path + '/cursos');
    await page.goto(base + path, { waitUntil: 'domcontentloaded' });
    await expect(name).toHaveValue('Escola fictícia atualizada');
    await name.fill('Edição que será descartada');
    await answerWithKeyboard(
      page,
      page.getByRole('link', { name: 'Página inicial', exact: true }),
      true,
    );
    await expect(page).toHaveURL(base + '/');
    expect(nativeDialogs).toEqual([]);
  } finally {
    await studentContext.close();
    await page.close();
    try {
      await close();
    } finally {
      await cleanStorage();
    }
  }
});
