import { chromium, firefox } from 'playwright';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const portal = 'http://portal.ete.localhost:3444';
const site = 'http://site.ete.localhost:3443';
const correio = 'http://127.0.0.1:8025';
const senhaDemo = 'Demo@12345';
const aluno = 'aluno.9900301@eteconectada.invalid';
const secretaria = 'secretaria.demo@eteconectada.invalid';
const novo = { email: 'ivo.barros@example.invalid', senha: 'Laboratorio@2026' };
const saida = new URL('../../saida/telas/', import.meta.url).pathname;
mkdirSync(saida, { recursive: true });

async function entrar(page, usuario, senha, nome) {
  await page.goto(portal + '/login', { waitUntil: 'networkidle' });
  const campo = page.getByLabel('CPF ou e-mail');
  const secreta = page.getByLabel('Senha', { exact: true });
  const botao = page.getByRole('button', { name: 'Entrar no portal' });
  await botao.waitFor();
  if (nome) await foto(nome + '-vazio', { campo, secreta, botao });
  await campo.fill(usuario);
  await secreta.fill(senha);
  if (nome) await foto(nome + '-preenchido', { campo, secreta, botao });
  await botao.click();
  await page
    .getByRole('button', { name: 'Abrir menu de serviços' })
    .waitFor({ timeout: 30_000 });
  await page.waitForLoadState('networkidle');
}

if (process.argv[2] === 'conferir') {
  // Depois de desligar e ligar: contas guardadas, em dois navegadores.
  for (const [nome, tipo] of Object.entries({ chromium, firefox })) {
    const navegador = await tipo.launch();
    for (const [usuario, senha] of [
      [aluno, senhaDemo],
      [secretaria, senhaDemo],
      [novo.email, novo.senha],
    ]) {
      const page = await (await navegador.newContext()).newPage();
      await entrar(page, usuario, senha);
      console.log(`${nome}: ${usuario} entrou`);
    }
    const page = await navegador.newPage();
    const resposta = await page.goto(site);
    assert.equal(resposta.status(), 200);
    await navegador.close();
  }
  process.exit(0);
}

const navegador = await chromium.launch({
  args: ['--lang=pt-BR'],
  env: { ...process.env, LANG: 'pt_BR.UTF-8', LANGUAGE: 'pt_BR' },
});
const passos = [];
let page;
const erros = [];

async function pessoa() {
  const contexto = await navegador.newContext({
    viewport: { width: 1280, height: 760 },
    deviceScaleFactor: 2,
    locale: 'pt-BR',
    timezoneId: 'America/Recife',
    acceptDownloads: true,
  });
  page = await contexto.newPage();
  page.on('pageerror', (erro) => erros.push(erro.message));
}
// Página inteira, menos quando há janela aberta por cima (ela é fixa na tela).
async function foto(nome, alvos = {}, { inteira = true } = {}) {
  await page.waitForTimeout(400);
  const rolagem = inteira ? await page.evaluate(() => scrollY) : 0;
  const caixas = {};
  for (const [chave, alvo] of Object.entries(alvos)) {
    const caixa = await alvo.first().boundingBox({ timeout: 5000 }).catch(() => null);
    caixas[chave] = caixa && { ...caixa, y: caixa.y + rolagem };
  }
  await page.screenshot({ path: `${saida}${nome}.png`, animations: 'disabled', fullPage: inteira });
  passos.push({ nome, url: page.url(), caixas });
  console.log('foto', nome, page.url());
}
const janelaAberta = { inteira: false };
const inteira = (nome) =>
  page.screenshot({ path: `${saida}${nome}.png`, fullPage: true });

try {
  await pessoa();
  await page.goto(site, { waitUntil: 'networkidle' });
  await foto('site', {
    acessar: page.getByRole('link', { name: /Acessar portal/i }),
  });

  // Aluno com conta pronta: login, declaração e PDF.
  await entrar(page, aluno, senhaDemo, 'login-aluno');
  const menu = page.getByRole('button', { name: 'Abrir menu de serviços' });
  await foto('aluno-inicio', { menu });
  await menu.click();
  const atalho = page.getByRole('link', { name: 'Declaração de vínculo' });
  await atalho.first().waitFor();
  await foto('aluno-menu', { atalho, sair: page.getByRole('button', { name: 'Sair' }) }, janelaAberta);
  await atalho.first().click();
  await page.waitForURL('**/declaracao');
  await page.waitForLoadState('networkidle');
  const gerar = page.getByRole('button', { name: 'Gerar declaração', exact: true });
  await foto('declaracao', { gerar });
  await gerar.click();
  const janela = page.getByRole('dialog', { name: 'Onde você nasceu?' });
  await janela.waitFor();
  await page.getByLabel('Estado de nascimento (UF)').selectOption('PE');
  await page.getByLabel('Município de nascimento').selectOption('2611606');
  const confirmo = page.getByRole('checkbox', {
    name: 'Confirmo que este é meu local de nascimento.',
  });
  await confirmo.check();
  const gerarJanela = janela.getByRole('button', { name: 'Gerar declaração', exact: true });
  await foto('declaracao-nascimento', { confirmo, gerar: gerarJanela }, janelaAberta);
  await gerarJanela.click();
  await page.getByText('Disponível para baixar', { exact: true }).first().waitFor({ timeout: 60_000 });
  await page.waitForLoadState('networkidle');
  const baixar = page.getByRole('button', { name: 'Baixar', exact: true });
  await foto('declaracao-pronta', { baixar });
  const [arquivo] = await Promise.all([page.waitForEvent('download'), baixar.first().click()]);
  await arquivo.saveAs(saida + 'declaracao.pdf');
  execFileSync('pdftoppm', ['-r', '150', '-png', '-singlefile', saida + 'declaracao.pdf', saida + 'declaracao-pdf']);

  // Primeiro acesso com um aluno sem conta.
  await pessoa();
  await page.goto(portal + '/cadastro', { waitUntil: 'networkidle' });
  const matricula = page.getByLabel('Matrícula');
  const nascimento = page.getByLabel('Data de nascimento');
  const responsavel = page.getByLabel('Nome completo do pai ou da mãe');
  const conferir = page.getByRole('button', { name: /Conferir cadastro/ });
  await foto('cadastro-vazio', { matricula, nascimento, responsavel, conferir });
  await matricula.fill('9900306');
  await nascimento.fill('2008-06-06');
  await responsavel.fill('César Barros Mota');
  await foto('cadastro-preenchido', { matricula, nascimento, responsavel, conferir });
  await conferir.click();
  const cpf = page.getByLabel('CPF', { exact: true });
  await cpf.waitFor();
  await cpf.fill('99999030610');
  await page.getByLabel('E-mail', { exact: true }).fill(novo.email);
  await page.getByLabel('Nova senha').fill(novo.senha);
  await page.getByLabel('Confirme a senha').fill(novo.senha);
  const enviar = page.getByRole('button', { name: /Confirmar dados e enviar link/ });
  await foto('cadastro-conta', { cpf, enviar }, janelaAberta);
  await enviar.click();
  await page.waitForTimeout(2500);
  await foto('cadastro-enviado', {}, janelaAberta);

  await page.goto(correio, { waitUntil: 'networkidle' });
  const mensagem = page.getByText(novo.email).first();
  await mensagem.waitFor();
  await foto('correio', { mensagem }, janelaAberta);
  await mensagem.click();
  await page.waitForTimeout(1500);
  const quadro = page.frameLocator('iframe').first();
  const link = quadro.getByRole('link').first();
  await foto('correio-aberto', { link }, janelaAberta);
  const destino = await link.getAttribute('href');
  assert.ok(destino.startsWith(portal + '/confirmar-email'), destino);
  await page.goto(destino, { waitUntil: 'networkidle' });
  const confirmar = page.getByRole('button', { name: 'Confirmar e-mail' });
  await foto('confirmar', { confirmar });
  await confirmar.click();
  await page.getByText(/Sua conta está ativa/).waitFor();
  await foto('confirmado');
  await entrar(page, novo.email, novo.senha);
  await foto('novo-inicio');

  // Secretaria: alunos e personalização do site.
  await pessoa();
  await entrar(page, secretaria, senhaDemo, 'login-secretaria');
  const menuEquipe = page.getByRole('button', { name: 'Abrir menu de serviços' });
  await foto('secretaria-inicio', { menu: menuEquipe });
  await menuEquipe.click();
  await page.waitForTimeout(600);
  await foto('secretaria-menu', {}, janelaAberta);
  for (const tela of ['alunos', 'declaracoes', 'historico', 'site']) {
    await page.goto(`${portal}/secretaria/${tela}`, { waitUntil: 'networkidle' });
    await foto('secretaria-' + tela);
  }
} catch (erro) {
  await inteira('falha').catch(() => {});
  throw erro;
} finally {
  writeFileSync(saida + 'passos.json', JSON.stringify(passos, null, 2));
  console.log('erros de página:', erros);
  await navegador.close();
}
