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
    // A turma nova abre direto em Editar turma (nome e foto são opcionais).
    const naming = page.getByRole('dialog', { name: 'Editar turma' });
    await expect(naming.getByText('TDS1IN-Z')).toBeVisible();
    await naming.getByRole('button', { name: 'Voltar', exact: true }).click();
    await expect(naming).toBeHidden();
    const row = classes.getByRole('listitem').filter({ hasText: 'TDS1IN-Z' });
    await expect(row.getByText('0 alunos', { exact: false })).toBeVisible();
    await row
      .getByRole('button', {
        name: 'Adicionar aluno à turma TDS1IN-Z',
        exact: true,
      })
      .click();
    const student = page.getByRole('dialog', { name: 'Adicionar aluno' });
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
    await expect(row.getByText('1 aluno', { exact: true })).toBeVisible();
    await expect(row.getByText('1 a conferir')).toBeVisible();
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
    await expect(row.getByText('1 a conferir')).toHaveCount(0);
    expect(
      await env.db.enrollment.count({
        where: { className: 'TDS1IN-Z', status: 'ACTIVE' },
      }),
    ).toBe(1);
    // Matrícula confirmada ainda não cria conta: falta liberar o primeiro acesso.
    await expect(row.getByText('1 sem primeiro acesso')).toBeVisible();
    await row
      .getByRole('button', {
        name: 'Liberar primeiro acesso da turma TDS1IN-Z',
        exact: true,
      })
      .click();
    const release = page.getByRole('dialog', {
      name: 'Liberar primeiro acesso da turma',
    });
    await release.getByLabel('Motivo').fill('Turma liberada no teste');
    await release.getByRole('checkbox').check();
    await release
      .getByRole('button', { name: 'Liberar 1 aluno(s)', exact: true })
      .click();
    await expect(
      release.getByText(/liberado\(s\) para o primeiro acesso/),
    ).toBeVisible();
    await release.getByRole('button', { name: 'Fechar', exact: true }).click();
    await expect(row.getByText('1 sem primeiro acesso')).toHaveCount(0);
    expect(
      await env.db.student.count({ where: { registrationAllowed: true } }),
    ).toBe(1);
    // Turma inteira colada da planilha: confere sem gravar e inclui tudo de uma vez.
    await row
      .getByRole('button', {
        name: 'Importar lista de alunos para a turma TDS1IN-Z',
        exact: true,
      })
      .click();
    const list = page.getByRole('dialog', { name: 'Importar lista de alunos' });
    await list
      .getByRole('textbox', { name: 'Lista de alunos', exact: true })
      .fill(
        'Matrícula\tNome\tNascimento\n' +
          '00300901\tPessoa Fictícia Colada Um\t05/03/2009\n' +
          '00300902\tPessoa Fictícia Colada Dois\t2009-04-07',
      );
    await list
      .getByRole('button', { name: 'Conferir lista', exact: true })
      .click();
    await expect(list.getByText('2 alunos conferidos.')).toBeVisible();
    expect(
      await env.db.enrollment.count({ where: { className: 'TDS1IN-Z' } }),
    ).toBe(1);
    await list
      .getByRole('button', { name: 'Incluir 2 alunos na turma', exact: true })
      .click();
    await expect(
      classes.getByText('2 alunos incluídos na turma TDS1IN-Z.'),
    ).toBeVisible();
    expect(
      await env.db.enrollment.count({ where: { className: 'TDS1IN-Z' } }),
    ).toBe(3);
    await row
      .getByRole('button', { name: /Ver alunos da turma TDS1IN-Z/ })
      .click();
    await expect(
      page
        .getByRole('region', { name: 'Resultado da busca de alunos' })
        .getByText('Aluna Fictícia de Teste', { exact: true }),
    ).toBeVisible();
    // Na lista, quem não foi liberado não aparece como "sem bloqueio".
    const found = page.getByRole('list', { name: 'Alunos encontrados' });
    const released = found
      .getByRole('listitem')
      .filter({ hasText: 'Aluna Fictícia de Teste' });
    const waiting = found
      .getByRole('listitem')
      .filter({ hasText: 'Pessoa Fictícia Colada Um' });
    await expect(released).toContainText('Acesso sem bloqueio');
    await expect(waiting).toContainText('Primeiro acesso não liberado');
    await expect(waiting).not.toContainText('Acesso sem bloqueio');
    await waiting
      .getByRole('button', {
        name: 'Ver aluno e bloqueios de Pessoa Fictícia Colada Um',
        exact: true,
      })
      .click();
    const detail = page.getByRole('dialog', {
      name: 'Dados e bloqueios do aluno',
    });
    await detail
      .getByRole('button', { name: 'Liberar primeiro acesso', exact: true })
      .click();
    const action = page.getByRole('dialog', {
      name: 'Liberar primeiro acesso',
      exact: true,
    });
    await action.getByLabel('Motivo').fill('Aluna conferida no balcão');
    await action.getByRole('checkbox').check();
    await action
      .getByRole('button', { name: 'Confirmar alteração', exact: true })
      .click();
    await expect(
      detail.getByRole('button', {
        name: 'Suspender primeiro acesso',
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      detail.getByText('Liberação do primeiro acesso', { exact: true }),
    ).toBeVisible();
    await page.goto(env.base + '/');
    await page
      .getByRole('button', { name: /1\s*aluno sem primeiro acesso liberado/ })
      .click();
    await expect(
      page.getByRole('heading', { name: 'Pessoa Fictícia Colada Dois' }),
    ).toBeVisible();
    await expect(page.getByText('1 aluno encontrado.')).toBeVisible();
  } finally {
    await env.close();
    if (previous === undefined) delete process.env.DECLARATION_REGISTRY_PREVIEW;
    else process.env.DECLARATION_REGISTRY_PREVIEW = previous;
  }
});
