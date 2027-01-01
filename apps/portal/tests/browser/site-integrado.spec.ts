import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  expect,
  test,
  webkit,
  type Browser,
  type BrowserContext,
  type Page,
} from '@playwright/test';
import { openTestEnvironment } from '../../scripts/test-environment';
import { openTestSite } from '../../scripts/test-site-server';
import { hashPassword } from '../../src/lib/password';

// EC-153: teste integrado do portal com o site.
// 1. A secretaria publica foto da biblioteca num curso e em projetos das duas
//    modalidades e edita uma sala; a prévia não aparece no site antes de
//    publicar; o site mostra tudo e os atalhos levam ao portal.
// 2. Restaurar uma versão anterior volta o site para ela.
// 3. As duas manutenções pelo painel e as quatro combinações (nenhuma, site,
//    portal, ambas) para visitante, aluno e secretaria, no Chromium e, quando
//    instalado, no WebKit.
const password = 'Integrado#2026';

async function login(page: Page, base: string, email: string) {
  await page.goto(base + '/login', { waitUntil: 'domcontentloaded' });
  await page.getByLabel('CPF ou e-mail', { exact: true }).fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Entrar no portal' }).click();
  // O portal de teste pode estar compilando rotas; o login demora mais.
  await expect(page).toHaveURL(base + '/', { timeout: 30_000 });
}

// Abre um painel <details> e espera o conteúdo; repete se o clique foi antes
// de a página terminar de carregar.
async function openPanel(page: Page, title: string, field: string) {
  const panel = page.locator('details').filter({ hasText: title });
  await expect(async () => {
    if (!(await panel.evaluate((el) => (el as HTMLDetailsElement).open)))
      await panel.locator('summary').first().click();
    await expect(panel.getByLabel(field)).toBeVisible({ timeout: 5_000 });
  }).toPass({ timeout: 60_000 });
  return panel;
}

// No next dev a primeira chamada a uma página compila a rota; repete a
// conferência até ela passar.
async function eventually(check: () => Promise<void>) {
  await expect(check).toPass({ timeout: 90_000 });
}

test.setTimeout(540_000);

test('publicação e manutenções do site e do portal, de ponta a ponta', async ({
  page,
  browser,
}) => {
  const storage = await mkdtemp(join(tmpdir(), 'ete-integrado-'));
  const saved = process.env.MEDIA_STORAGE_DIR;
  process.env.MEDIA_STORAGE_DIR = storage;
  const env = await openTestEnvironment({ http: true });
  const site = await openTestSite(env.base);
  const consoleErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  const extra: Browser[] = [];
  const contexts: BrowserContext[] = [];
  try {
    const secretaryEmail = `secretaria.${randomUUID()}@example.invalid`;
    const studentEmail = `aluno.${randomUUID()}@example.invalid`;
    const passwordHash = await hashPassword(password);
    await env.db.account.create({
      data: {
        email: secretaryEmail,
        staffName: 'Secretaria fictícia do teste integrado',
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
            fullName: 'Estudante fictício integrado',
            birthDate: new Date('2008-01-01'),
          },
        },
      },
    });
    await login(page, env.base, secretaryEmail);

    // 1a. Foto na biblioteca, liberada para o site.
    await page.goto(env.base + '/secretaria/site/midia');
    await expect(page.getByText('Nenhum item ainda.')).toBeVisible({
      timeout: 30_000,
    });
    const photo = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 1200;
      canvas.height = 800;
      const context = canvas.getContext('2d')!;
      context.fillStyle = '#1f5fbf';
      context.fillRect(0, 0, 1200, 800);
      context.fillStyle = '#f2c230';
      context.fillRect(300, 200, 600, 400);
      return canvas.toDataURL('image/jpeg', 0.9).split(',')[1];
    });
    await page.getByLabel('Arquivo', { exact: true }).setInputFiles({
      name: 'laboratorio.jpg',
      mimeType: 'image/jpeg',
      buffer: Buffer.from(photo, 'base64'),
    });
    await page.getByLabel('Nome na biblioteca').fill('Laboratório fictício');
    await page
      .getByLabel('Descrição da imagem')
      .fill('Bancada azul com caixa amarela no laboratório');
    await page.getByLabel(/Pode aparecer no site/).check();
    await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
    await expect(page.getByText('Item adicionado à biblioteca.')).toBeVisible();

    // 1b. Curso com a foto (rascunho).
    await page.goto(env.base + '/secretaria/site/cursos');
    await expect(page.getByText('Carregando os cursos…')).toBeHidden({
      timeout: 30_000,
    });
    const course = page.locator('form > details').first();
    await course
      .getByLabel('Resumo')
      .fill('Resumo integrado do curso de Administração.');
    await course
      .getByRole('checkbox', { name: 'Laboratório fictício' })
      .check();
    await page.getByRole('button', { name: 'Salvar rascunho' }).click();
    await expect(page.getByText(/Rascunho salvo/)).toBeVisible();

    // 1c. Um projeto de cada modalidade, o do Integrado em destaque.
    await page.goto(env.base + '/secretaria/site/projetos');
    await expect(page.getByText('Carregando os projetos…')).toBeHidden({
      timeout: 30_000,
    });
    for (const [title, mode, highlight] of [
      ['Mostra integrada de ciências', 'INTEGRADO', true],
      ['Feira integrada de saúde', 'SUBSEQUENTE', false],
    ] as const) {
      await page.getByRole('button', { name: 'Adicionar projeto' }).click();
      const project = page.locator('form > details').last();
      await project.getByLabel('Título').fill(title);
      await project
        .getByLabel('Modalidade', { exact: true })
        .selectOption(mode);
      await project.getByLabel('Cursos envolvidos').fill('Cursos técnicos');
      await project.getByLabel('Resumo').fill(`Resumo de ${title}.`);
      await project
        .getByRole('checkbox', { name: 'Laboratório fictício' })
        .check();
      if (highlight) await project.getByLabel(/Destacar/).check();
      await project.getByLabel(/Mostrar no site/).check();
    }
    await page.getByRole('button', { name: 'Salvar rascunho' }).click();
    await expect(page.getByText(/Rascunho salvo/)).toBeVisible();

    // 1d. Sala: o editor mostra a prévia; o site ainda não.
    await page.goto(env.base + '/secretaria/site');
    await page
      .getByLabel('Espaço a editar')
      .selectOption({ label: 'Salas de aula' });
    await page
      .getByLabel('Resumo do espaço')
      .fill('Resumo integrado das salas, versão 1.');
    // O resumo aparece no cartão do carrossel e na página do espaço.
    await expect(
      page
        .getByRole('region', { name: 'Prévia do espaço' })
        .getByText('Resumo integrado das salas, versão 1.'),
    ).toHaveCount(2);
    await page.getByRole('button', { name: 'Salvar rascunho' }).first().click();
    await expect(page.getByText(/Rascunho salvo/).first()).toBeVisible();

    // O site espera o portal por 2 s; aquece as rotas públicas do portal.
    for (const path of [
      '/api/publico/conteudo',
      '/api/publico/manutencao',
      '/api/publico/midia',
    ])
      await page.request.get(env.base + path);
    const visitor = await browser.newContext();
    contexts.push(visitor);
    const home = await visitor.newPage();
    await home.setViewportSize({ width: 320, height: 900 });
    await eventually(async () => {
      await home.goto(site.base + '/estrutura/salas-de-aula');
      await expect(home.getByRole('heading', { level: 1 })).toBeVisible({
        timeout: 5_000,
      });
    });
    await expect(
      home.getByText('Resumo integrado das salas, versão 1.'),
    ).toHaveCount(0);

    // 1e. Publicar: o site mostra curso, projetos, sala e foto.
    await page.getByRole('button', { name: 'Publicar no site' }).click();
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: 'Publicar' })
      .click();
    await eventually(async () => {
      await home.goto(site.base + '/');
      await expect(
        home.getByText('Resumo integrado do curso de Administração.'),
      ).toBeVisible({ timeout: 5_000 });
    });
    const image = home
      .getByRole('img', {
        name: 'Bancada azul com caixa amarela no laboratório',
      })
      .first();
    const source = await image.getAttribute('src');
    expect(source).toMatch(/^\/midia\//);
    await eventually(async () => {
      const response = await home.request.get(site.base + source);
      expect(response.status()).toBe(200);
      expect(response.headers()['content-type']).toBe('image/jpeg');
      expect(response.headers()['cache-control']).toBe('public, max-age=300');
    });
    // Projetos: Integrado com o destaque primeiro; Subsequente pelo teclado.
    const projects = home.locator('#projetos');
    await projects.scrollIntoViewIfNeeded();
    await expect(
      projects.getByRole('article').first().getByRole('heading'),
    ).toHaveText('Mostra integrada de ciências');
    const tabs = projects.getByRole('tab');
    await tabs.first().focus();
    await home.keyboard.press('ArrowRight');
    await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
    await expect(
      projects.getByRole('heading', { name: 'Feira integrada de saúde' }),
    ).toBeVisible();
    // Atalhos do portal levam ao portal de teste.
    expect(
      await home.locator(`a[href^="${env.base}"]`).count(),
    ).toBeGreaterThan(0);
    expect(
      await home.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    await eventually(async () => {
      await home.goto(site.base + '/estrutura/salas-de-aula');
      await expect(
        home.getByText('Resumo integrado das salas, versão 1.'),
      ).toBeVisible({ timeout: 5_000 });
    });

    // 2. Versão 2 da sala e restauração da versão 1.
    await page.goto(env.base + '/secretaria/site');
    await page
      .getByLabel('Espaço a editar')
      .selectOption({ label: 'Salas de aula' });
    await page
      .getByLabel('Resumo do espaço')
      .fill('Resumo integrado das salas, versão 2.');
    await page.getByRole('button', { name: 'Salvar rascunho' }).first().click();
    await expect(page.getByText(/Rascunho salvo/).first()).toBeVisible();
    await page.getByRole('button', { name: 'Publicar no site' }).click();
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: 'Publicar' })
      .click();
    await eventually(async () => {
      await home.goto(site.base + '/estrutura/salas-de-aula');
      await expect(
        home.getByText('Resumo integrado das salas, versão 2.'),
      ).toBeVisible({ timeout: 5_000 });
    });
    await page.getByRole('button', { name: 'Restaurar versão 1' }).click();
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: 'Restaurar e publicar' })
      .click();
    await eventually(async () => {
      await home.goto(site.base + '/estrutura/salas-de-aula');
      await expect(
        home.getByText('Resumo integrado das salas, versão 1.'),
      ).toBeVisible({ timeout: 5_000 });
    });

    // 2b. Estado vazio (aceite da EC-150): sem projetos visíveis do
    // Subsequente, a aba mostra o aviso em vez de uma lista vazia.
    const siteApi = env.base + '/api/secretaria/site';
    const origin = { Origin: env.base };
    let editor = await (
      await page.request.post(siteApi, {
        headers: origin,
        data: { operation: 'read' },
      })
    ).json();
    const integradoOnly = editor.draft.content.projetos.map(
      (project: { modalidade: string }) => ({
        ...project,
        visivel: project.modalidade === 'INTEGRADO',
      }),
    );
    editor = await (
      await page.request.post(siteApi, {
        headers: origin,
        data: {
          operation: 'save',
          revision: editor.draft.revision,
          content: { ...editor.draft.content, projetos: integradoOnly },
        },
      })
    ).json();
    expect(
      (
        await page.request.post(siteApi, {
          headers: origin,
          data: { operation: 'publish', revision: editor.draft.revision },
        })
      ).status(),
    ).toBe(200);
    await eventually(async () => {
      await home.goto(site.base + '/');
      const section = home.locator('#projetos');
      await section.getByRole('tab', { name: 'Subsequente' }).click();
      await expect(
        section.getByText('Em breve, os projetos desta modalidade.'),
      ).toBeVisible({ timeout: 5_000 });
    });

    // 3a. Painéis: a secretaria liga e desliga as duas manutenções.
    await page.goto(env.base + '/secretaria/site');
    for (const [title, field, action, on, off] of [
      [
        'Manutenção do site público',
        'Mostrar aviso de manutenção no site',
        'Mostrar o aviso',
        'Manutenção do site ativada.',
        'Site público disponível.',
      ],
      [
        'Manutenção do portal do aluno',
        'Colocar o portal em manutenção para os alunos',
        'Colocar em manutenção',
        'Manutenção do portal ativada',
        'Portal disponível para os alunos.',
      ],
    ] as const) {
      const panel = await openPanel(page, title, field);
      const question = page.getByRole('alertdialog');
      await panel.getByLabel(field).check();
      await panel.getByRole('button', { name: 'Aplicar manutenção' }).click();
      await question.getByRole('button', { name: action }).click();
      await expect(page.getByText(on).first()).toBeVisible();
      await panel.getByLabel(field).uncheck();
      await panel.getByRole('button', { name: 'Aplicar manutenção' }).click();
      await question
        .getByRole('button', { name: 'Encerrar manutenção' })
        .click();
      await expect(page.getByText(off).first()).toBeVisible();
    }

    // 3b. As quatro combinações, por perfil e navegador.
    // Grava só quando o estado muda: as gravações da secretaria têm limite
    // (20 a cada 5 minutos por conta).
    const setMaintenance = async (
      staff: Page,
      kind: 'site' | 'portal',
      enabled: boolean,
    ) => {
      const url =
        env.base +
        (kind === 'site'
          ? '/api/secretaria/site/manutencao'
          : '/api/secretaria/manutencao');
      const headers = { Origin: env.base };
      // O preparo das combinações compartilha a cota da escola com os
      // painéis. Só repetir quando a API recusar antes de gravar e indicar
      // a espera da janela global de um minuto. Não repetir falhas da UI.
      const prepare = async (data: Record<string, unknown>) => {
        const send = () => staff.request.post(url, { headers, data });
        let response = await send();
        if (response.status() === 429) {
          const seconds = Number(response.headers()['retry-after']);
          expect(Number.isInteger(seconds)).toBe(true);
          expect(seconds).toBeGreaterThan(0);
          expect(seconds).toBeLessThanOrEqual(60);
          await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
          response = await send();
        }
        expect(response.status()).toBe(200);
        return response.json();
      };
      const current = await prepare({ operation: 'read' });
      if (current.state.enabled === enabled) return;
      const updated = await prepare({
        operation: 'set',
        revision: current.state.revision,
        enabled,
        message: enabled ? `Aviso fictício de manutenção do ${kind}.` : '',
      });
      expect(updated.state.enabled).toBe(enabled);
    };
    const engines: Array<[string, Browser]> = [['Chromium', browser]];
    const webkitBrowser = await webkit.launch().catch(() => null);
    if (webkitBrowser) {
      extra.push(webkitBrowser);
      engines.push(['WebKit', webkitBrowser]);
    } else
      test.info().annotations.push({
        type: 'aviso',
        description:
          'WebKit não instalado neste ambiente; combinações conferidas só no Chromium.',
      });
    for (const [engine, engineBrowser] of engines) {
      const make = async () => {
        const context = await engineBrowser.newContext();
        contexts.push(context);
        return context.newPage();
      };
      const visitorPage = await make();
      const studentPage = await make();
      const staffPage = await make();
      // Uma secretaria por navegador, para não somar gravações na mesma conta.
      const engineStaff = `secretaria.${engine.toLowerCase()}.${randomUUID()}@example.invalid`;
      await env.db.account.create({
        data: {
          email: engineStaff,
          staffName: `Secretaria fictícia ${engine}`,
          role: 'secretary',
          status: 'active',
          passwordHash,
        },
      });
      await login(studentPage, env.base, studentEmail);
      await login(staffPage, env.base, engineStaff);
      for (const [siteDown, portalDown] of [
        [false, false],
        [true, false],
        [false, true],
        [true, true],
      ] as const) {
        const label = `${engine}: site ${siteDown ? 'em manutenção' : 'no ar'}, portal ${portalDown ? 'em manutenção' : 'no ar'}`;
        await setMaintenance(staffPage, 'site', siteDown);
        await setMaintenance(staffPage, 'portal', portalDown);
        // Visitante: o site segue a manutenção do site; o login do portal abre.
        await eventually(async () => {
          const response = await visitorPage.goto(site.base + '/');
          expect(response?.status(), label).toBe(siteDown ? 503 : 200);
          await expect(
            visitorPage.getByRole('heading', { name: 'Site em manutenção' }),
            label,
          ).toHaveCount(siteDown ? 1 : 0);
          expect(
            (await visitorPage.goto(env.base + '/login'))?.status(),
            label,
          ).toBe(200);
        });
        // Aluno: vê o aviso só com o portal em manutenção.
        await eventually(async () => {
          await studentPage.goto(env.base + '/');
          await expect(
            studentPage.getByRole('heading', { name: 'Portal em manutenção' }),
            label,
          ).toHaveCount(portalDown ? 1 : 0);
        });
        // Secretaria: entra sempre e alcança os controles.
        await eventually(async () => {
          await staffPage.goto(env.base + '/secretaria/site');
          await expect(
            staffPage.getByRole('heading', { name: 'Personalização do site' }),
            label,
          ).toBeVisible({ timeout: 5_000 });
          await expect(
            staffPage.getByText('Manutenção do portal do aluno'),
            label,
          ).toBeVisible({ timeout: 5_000 });
        });
        // Servidor: pedidos do aluno param só com o portal; o QR segue.
        expect(
          (
            await studentPage.request.get(
              env.base + '/api/declaracao/solicitacoes',
            )
          ).status() === 503,
          label,
        ).toBe(portalDown);
        expect(
          (
            await visitorPage.request.post(
              env.base + '/api/documentos/verificacao',
              { headers: { Origin: env.base }, data: { code: 'X' } },
            )
          ).status(),
          label,
        ).not.toBe(503);
      }
      await setMaintenance(staffPage, 'site', false);
      await setMaintenance(staffPage, 'portal', false);
    }
    expect(consoleErrors.filter((message) => /hydrat/i.test(message))).toEqual(
      [],
    );
  } finally {
    for (const context of contexts) await context.close().catch(() => {});
    for (const other of extra) await other.close().catch(() => {});
    site.close();
    await env.close();
    await rm(storage, { recursive: true, force: true });
    if (saved === undefined) delete process.env.MEDIA_STORAGE_DIR;
    else process.env.MEDIA_STORAGE_DIR = saved;
  }
});
