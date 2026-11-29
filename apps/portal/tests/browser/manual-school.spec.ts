import { test, expect } from '@playwright/test';
import { randomBytes, randomUUID } from 'node:crypto';
import { openTestEnvironment } from '../../scripts/test-environment';
import { hashSessionToken } from '../../src/lib/session';

test('secretaria cria turma vazia e confere cadastro de aluno', async ({
  page,
}) => {
  const previous = process.env.DECLARATION_REGISTRY_PREVIEW;
  process.env.DECLARATION_REGISTRY_PREVIEW = 'true';
  const env = await openTestEnvironment({ http: true });
  try {
    const account = await env.db.account.create({
      data: {
        email: randomUUID() + '@example.invalid',
        staffName: 'Secretaria fictícia',
        role: 'secretary',
        status: 'active',
        passwordHash: 'ficticio',
      },
    });
    const token = randomBytes(32).toString('base64url');
    await env.db.session.create({
      data: {
        accountId: account.id,
        tokenHash: hashSessionToken(token),
        expiresAt: new Date(Date.now() + 600_000),
      },
    });
    await page
      .context()
      .addCookies([
        { name: 'ete_portal_session', value: token, url: env.base },
      ]);
    await page.goto(env.base + '/secretaria/alunos');
    const classes = page.getByRole('region', { name: 'Turmas', exact: true });
    await classes
      .getByRole('button', { name: 'Cadastrar turma', exact: true })
      .click();
    const create = classes.getByRole('form', {
      name: 'Cadastro de turma',
      exact: true,
    });
    await create.getByLabel('Nome da turma na planilha').fill('TDS1IN-Z');
    await create.getByLabel('Ano letivo').fill('2026');
    await create
      .getByRole('button', { name: 'Salvar turma', exact: true })
      .click();
    const row = classes.getByRole('listitem').filter({ hasText: 'TDS1IN-Z' });
    await expect(row.getByText('0 aluno(s)', { exact: false })).toBeVisible();
    await row
      .getByRole('button', {
        name: 'Adicionar aluno à turma TDS1IN-Z',
        exact: true,
      })
      .click();
    const student = row.getByRole('form', {
      name: 'Cadastro individual',
      exact: true,
    });
    await student
      .getByLabel('Nome completo do aluno')
      .fill('Aluna Fictícia de Teste');
    await student.getByLabel('Matrícula', { exact: true }).fill('00130827');
    await student.getByLabel('Data de nascimento').fill('2008-05-10');
    await student
      .getByLabel('Primeira filiação, se constar no registro')
      .fill('Filiação Fictícia de Teste');
    await student
      .getByRole('button', { name: 'Conferir cadastro', exact: true })
      .click();
    const confirm = student.getByRole('button', {
      name: 'Confirmar cadastro',
      exact: true,
    });
    await expect(confirm).toBeVisible();
    expect(await env.db.student.count()).toBe(0);
    await confirm.click();
    await expect(row.getByText('1 aluno(s)', { exact: false })).toBeVisible();
    await expect(row.getByText('1 matrícula(s) a conferir')).toBeVisible();
    await row
      .getByRole('button', {
        name: 'Confirmar matrículas da turma TDS1IN-Z',
        exact: true,
      })
      .click();
    const batch = page.getByRole('dialog', {
      name: 'Confirmar matrículas da turma',
    });
    await batch.getByLabel('Motivo').fill('Lista conferida no teste');
    await batch.getByRole('checkbox').check();
    await batch
      .getByRole('button', { name: 'Confirmar 1 matrícula(s)', exact: true })
      .click();
    await expect(
      batch.getByText(/matrícula\(s\) confirmada\(s\)/),
    ).toBeVisible();
    await batch.getByRole('button', { name: 'Fechar', exact: true }).click();
    await expect(row.getByText('1 matrícula(s) a conferir')).toHaveCount(0);
    expect(
      await env.db.enrollment.count({
        where: { className: 'TDS1IN-Z', status: 'ACTIVE' },
      }),
    ).toBe(1);
    await row
      .getByRole('button', { name: /Ver alunos da turma TDS1IN-Z/ })
      .click();
    await expect(
      page
        .getByRole('region', { name: 'Resultado da busca de alunos' })
        .getByText('Aluna Fictícia de Teste', { exact: true }),
    ).toBeVisible();
  } finally {
    await env.close();
    if (previous === undefined) delete process.env.DECLARATION_REGISTRY_PREVIEW;
    else process.env.DECLARATION_REGISTRY_PREVIEW = previous;
  }
});
