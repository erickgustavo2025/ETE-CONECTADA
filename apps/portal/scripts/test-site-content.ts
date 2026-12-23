import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { openTestEnvironment, reportTestFailure } from './test-environment';
import { hashPassword } from '../src/lib/password';
import { initialSiteContent } from '../../../shared/site-content/site-content';
import {
  cursos,
  initialCourse,
} from '../../../shared/site-content/site-courses';

// EC-139: rascunho não aparece no site; publicar, restaurar, concorrência,
// autorização e histórico imutável, pelo HTTP do portal em banco descartável.
async function main() {
  const env = await openTestEnvironment({ http: true }),
    { db, base } = env;
  try {
    const password = 'ConteudoSite#123';
    const staff = async (name: string, role = 'secretary') =>
      db.account.create({
        data: {
          staffName: name,
          role,
          status: 'active',
          email: randomUUID() + '@example.invalid',
          passwordHash: await hashPassword(password),
        },
      });
    const ana = await staff('Secretaria fictícia Ana');
    const bia = await staff('Secretaria fictícia Bia');
    const pupil = await db.student.create({
      data: {
        fullName: 'Aluno fictício do site',
        birthDate: new Date('2008-01-01'),
        account: {
          create: {
            email: randomUUID() + '@example.invalid',
            role: 'student',
            status: 'active',
            passwordHash: await hashPassword(password),
          },
        },
      },
      include: { account: true },
    });
    const login = async (email: string | null) => {
      const response = await fetch(base + '/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: base },
        body: JSON.stringify({ identifier: email, password }),
      });
      assert.equal(response.status, 200);
      return response.headers.get('set-cookie')!.split(';')[0];
    };
    const [anaCookie, biaCookie, pupilCookie] = [
      await login(ana.email),
      await login(bia.email),
      await login(pupil.account!.email),
    ];
    const post = (cookie: string | null, body: object, origin = base) =>
      fetch(base + '/api/secretaria/site', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: origin,
          ...(cookie ? { Cookie: cookie } : {}),
        },
        body: JSON.stringify(body),
      });
    const ok = async (cookie: string, body: object) => {
      const response = await post(cookie, body);
      const data = await response.json();
      assert.equal(response.status, 200, JSON.stringify(data));
      return data;
    };
    const publicContent = async () => {
      const response = await fetch(base + '/api/publico/conteudo');
      if (response.status === 204) return null;
      assert.equal(response.status, 200);
      const data = await response.json();
      assert.deepEqual(Object.keys(data).sort(), [
        'content',
        'publishedAt',
        'version',
      ]);
      return data;
    };

    // Autorização: sem sessão, aluno, outra origem e operação desconhecida.
    assert.equal((await post(null, { operation: 'read' })).status, 401);
    assert.equal((await post(pupilCookie, { operation: 'read' })).status, 403);
    assert.equal(
      (
        await post(
          anaCookie,
          { operation: 'read' },
          'https://outro.example.invalid',
        )
      ).status,
      403,
    );
    assert.equal((await post(anaCookie, { operation: 'apagar' })).status, 400);
    assert.equal(
      (await post(anaCookie, { operation: 'read', extra: 1 })).status,
      400,
    );

    // Primeira leitura: rascunho parte do texto atual do site e nada publicado.
    let state = await ok(anaCookie, { operation: 'read' });
    assert.deepEqual(state.draft.content, initialSiteContent);
    assert.equal(state.draft.revision, 0);
    assert.equal(state.draft.unpublished, false);
    assert.equal(state.published, null);
    assert.equal(await publicContent(), null);
    assert.equal(
      (await post(anaCookie, { operation: 'publish', revision: 0 })).status,
      409,
    );

    // Rascunho salvo aparece na prévia da secretaria, não no site.
    const v1 = {
      ...initialSiteContent,
      history: ['Primeira versão pública.', 'Segundo parágrafo.'],
    };
    state = await ok(anaCookie, {
      operation: 'save',
      revision: 0,
      content: v1,
    });
    assert.equal(state.draft.revision, 1);
    assert.equal(state.draft.updatedBy, 'Secretaria fictícia Ana');
    assert.equal(state.draft.unpublished, true);
    assert.deepEqual(state.draft.content, v1);
    assert.equal(await publicContent(), null);

    // Conteúdo inválido não chega ao banco.
    const invalid = await post(anaCookie, {
      operation: 'save',
      revision: 1,
      content: { ...v1, history: [] },
    });
    assert.equal(invalid.status, 422);
    assert.match((await invalid.json()).error, /parágrafos/);

    // Publicação registra autoria e data; o site passa a ler a versão 1.
    state = await ok(anaCookie, { operation: 'publish', revision: 1 });
    assert.equal(state.published.number, 1);
    assert.equal(state.published.publishedBy, 'Secretaria fictícia Ana');
    assert.equal(state.draft.unpublished, false);
    let site = await publicContent();
    assert.equal(site.version, 1);
    assert.deepEqual(site.content, v1);
    assert.equal(
      (await post(anaCookie, { operation: 'publish', revision: 2 })).status,
      409,
      'publicar de novo o mesmo conteúdo',
    );

    // Edição concorrente: Bia salva primeiro; a revisão antiga de Ana é recusada.
    const v2 = { ...v1, schoolName: 'ETE Fictícia Editada' };
    await ok(biaCookie, { operation: 'save', revision: 2, content: v2 });
    const stale = await post(anaCookie, {
      operation: 'save',
      revision: 2,
      content: { ...v1, history: ['Edição perdida.'] },
    });
    assert.equal(stale.status, 409);
    assert.equal(
      (await post(anaCookie, { operation: 'publish', revision: 2 })).status,
      409,
    );
    state = await ok(anaCookie, { operation: 'read' });
    assert.deepEqual(state.draft.content, v2);
    assert.equal(state.draft.updatedBy, 'Secretaria fictícia Bia');
    assert.equal(
      (await publicContent()).version,
      1,
      'rascunho não altera o site',
    );

    state = await ok(biaCookie, { operation: 'publish', revision: 3 });
    assert.equal(state.published.number, 2);
    site = await publicContent();
    assert.equal(site.content.schoolName, 'ETE Fictícia Editada');

    // Restaurar a versão 1 cria a versão 3 e volta o site e o rascunho.
    assert.equal(
      (await post(anaCookie, { operation: 'restore', revision: 4, version: 2 }))
        .status,
      409,
    );
    assert.equal(
      (
        await post(anaCookie, {
          operation: 'restore',
          revision: 4,
          version: 99,
        })
      ).status,
      404,
    );
    state = await ok(anaCookie, {
      operation: 'restore',
      revision: 4,
      version: 1,
    });
    assert.equal(state.published.number, 3);
    assert.deepEqual(state.draft.content, v1);
    assert.deepEqual(
      state.versions.map(
        (v: { number: number; kind: string; restoredFrom: number | null }) => [
          v.number,
          v.kind,
          v.restoredFrom,
        ],
      ),
      [
        [3, 'RESTORE', 1],
        [2, 'PUBLISH', null],
        [1, 'PUBLISH', null],
      ],
    );
    site = await publicContent();
    assert.equal(site.version, 3);
    assert.deepEqual(site.content, v1);

    // EC-148: cursos com fotos da biblioteca. Publicar exige foto liberada.
    const bytes = Buffer.concat([
      Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08]),
      Buffer.from([0x00, 0x10, 0x00, 0x20, 0x03]),
      Buffer.alloc(120, 9),
    ]);
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    await db.mediaFile.create({
      data: { sha256, mime: 'image/jpeg', bytes, width: 32, height: 16 },
    });
    const photo = async (isPublic: boolean) => {
      const item = await db.mediaItem.create({
        data: { kind: 'IMAGE', requestKey: randomUUID(), createdById: ana.id },
      });
      await db.mediaVersion.create({
        data: {
          mediaId: item.id,
          number: 1,
          action: 'CREATE',
          fileSha256: sha256,
          title: 'Foto fictícia',
          altText: 'Alunos em aula prática',
          public: isPublic,
          removed: false,
          createdById: ana.id,
        },
      });
      return item.id;
    };
    const [released, pending] = [await photo(true), await photo(false)];
    const ds = cursos[1];
    const cursosEditados = {
      [ds.slug]: {
        ...initialCourse(ds),
        resumo: 'Resumo fictício do curso de sistemas.',
        fotos: [released, pending],
      },
    };
    state = await ok(anaCookie, {
      operation: 'save',
      revision: state.draft.revision,
      content: { ...v1, cursos: cursosEditados },
    });
    const blockedPublish = await post(anaCookie, {
      operation: 'publish',
      revision: state.draft.revision,
    });
    assert.equal(blockedPublish.status, 422);
    assert.match(
      (await blockedPublish.json()).error,
      /Desenvolvimento de Sistemas/,
    );
    await db.mediaVersion.create({
      data: {
        mediaId: pending,
        number: 2,
        action: 'EDIT',
        fileSha256: sha256,
        title: 'Foto fictícia',
        altText: 'Alunos em aula prática',
        public: true,
        removed: false,
        createdById: ana.id,
      },
    });
    state = await ok(anaCookie, {
      operation: 'publish',
      revision: state.draft.revision,
    });
    assert.equal(state.published.number, 4);
    site = await publicContent();
    assert.deepEqual(site.content.cursos[ds.slug].fotos, [released, pending]);
    assert.equal(
      site.content.cursos[ds.slug].resumo,
      'Resumo fictício do curso de sistemas.',
    );

    // EC-150: projeto com foto não liberada não publica; sem ela, publica.
    const hidden = await photo(false);
    const project = {
      id: randomUUID(),
      titulo: 'Projeto fictício de extensão',
      modalidade: 'SUBSEQUENTE',
      cursos: 'Enfermagem',
      ano: '2026',
      resumo: 'Resumo fictício do projeto.',
      descricao: '',
      destaque: false,
      link: '',
      fotos: [released, hidden],
      video: '',
      visivel: true,
    };
    state = await ok(anaCookie, {
      operation: 'save',
      revision: state.draft.revision,
      content: { ...state.draft.content, projetos: [project] },
    });
    const projectBlocked = await post(anaCookie, {
      operation: 'publish',
      revision: state.draft.revision,
    });
    assert.equal(projectBlocked.status, 422);
    assert.match((await projectBlocked.json()).error, /Projeto fictício/);
    state = await ok(anaCookie, {
      operation: 'save',
      revision: state.draft.revision,
      content: {
        ...state.draft.content,
        projetos: [{ ...project, fotos: [released] }],
      },
    });
    state = await ok(anaCookie, {
      operation: 'publish',
      revision: state.draft.revision,
    });
    site = await publicContent();
    assert.deepEqual(site.content.projetos[0].fotos, [released]);
    assert.equal(
      site.content.projetos[0].titulo,
      'Projeto fictício de extensão',
    );

    const maintenance = (cookie: string | null, body: object, origin = base) =>
      fetch(base + '/api/secretaria/site/manutencao', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: origin,
          ...(cookie ? { Cookie: cookie } : {}),
        },
        body: JSON.stringify(body),
      });
    const status = async () => {
      const response = await fetch(base + '/api/publico/manutencao');
      assert.equal(response.status, 200);
      assert.match(response.headers.get('cache-control') ?? '', /no-store/);
      return response.json();
    };
    const read = { operation: 'read' };
    const enable = {
      operation: 'set',
      revision: 0,
      enabled: true,
      message: 'Aviso fictício da manutenção.',
    };
    assert.equal((await maintenance(null, read)).status, 401);
    assert.equal((await maintenance(pupilCookie, read)).status, 403);
    assert.equal(
      (await maintenance(anaCookie, read, 'https://outro.example.invalid'))
        .status,
      403,
    );
    assert.deepEqual(await status(), { enabled: false, message: '' });
    assert.equal(
      (await maintenance(anaCookie, { ...enable, message: '  ' })).status,
      400,
    );
    assert.equal((await maintenance(anaCookie, enable)).status, 200);
    assert.equal((await maintenance(biaCookie, enable)).status, 409);
    assert.deepEqual(await status(), {
      enabled: true,
      message: enable.message,
    });
    // A manutenção não muda o conteúdo publicado (o último, com os cursos).
    assert.deepEqual((await publicContent()).content, site.content);
    const disable = {
      operation: 'set',
      revision: 1,
      enabled: false,
      message: '',
    };
    const stopped = await maintenance(biaCookie, disable);
    assert.equal(stopped.status, 200);
    assert.deepEqual(
      (await stopped.json()).events.map(
        (event: { revision: number; createdBy: string }) => [
          event.revision,
          event.createdBy,
        ],
      ),
      [
        [2, 'Secretaria fictícia Bia'],
        [1, 'Secretaria fictícia Ana'],
      ],
    );
    assert.deepEqual(await status(), { enabled: false, message: '' });
    // A manutenção não muda o conteúdo publicado (o último, com os cursos).
    assert.deepEqual((await publicContent()).content, site.content);
    await assert.rejects(
      db.$executeRaw`UPDATE site_maintenance_events SET message='alterado' WHERE revision=1`,
    );
    await assert.rejects(
      db.$executeRaw`DELETE FROM site_maintenance_events WHERE revision=1`,
    );
    await assert.rejects(db.$executeRaw`TRUNCATE site_maintenance_events`);
    assert.equal(await db.siteMaintenanceEvent.count(), 2);

    // Conta da secretaria sem acesso ativo perde a sessão aberta.
    await db.account.update({
      where: { id: bia.id },
      data: { status: 'pending', passwordHash: null },
    });
    assert.ok(
      [401, 403].includes(
        (await post(biaCookie, { operation: 'read' })).status,
      ),
    );

    // EC-161: prévia privada do site inteiro, com o rascunho salvo.
    const previewPass = (cookie: string | null, origin = base) =>
      fetch(base + '/api/secretaria/site/previa', {
        method: 'POST',
        headers: { Origin: origin, ...(cookie ? { Cookie: cookie } : {}) },
      });
    const readPreview = (pass: string | null) =>
      fetch(base + '/api/site/previa', {
        headers: pass ? { Authorization: `Bearer ${pass}` } : {},
      });
    // Conta própria: Ana já usou o limite de alterações neste teste.
    const cida = await staff('Secretaria fictícia Cida');
    const cidaCookie = await login(cida.email);
    assert.equal((await previewPass(null)).status, 401);
    assert.equal((await previewPass(pupilCookie)).status, 403);
    assert.equal(
      (await previewPass(cidaCookie, 'https://outra.example.invalid')).status,
      403,
    );
    state = await ok(cidaCookie, { operation: 'read' });
    state = await ok(cidaCookie, {
      operation: 'save',
      revision: state.draft.revision,
      content: {
        ...state.draft.content,
        schoolName: 'Escola fictícia só no rascunho',
      },
    });
    const created = await previewPass(cidaCookie);
    assert.equal(created.status, 200);
    assert.equal(created.headers.get('cache-control'), 'private, no-store');
    const { pass } = await created.json();
    assert.match(pass, /^[0-9a-f]{64}\.[0-9]{10}\.[A-Za-z0-9_-]{43}$/);
    const draftPreview = await readPreview(pass);
    assert.equal(draftPreview.status, 200);
    assert.equal(
      draftPreview.headers.get('cache-control'),
      'private, no-store',
    );
    assert.equal(
      (await draftPreview.json()).content.schoolName,
      'Escola fictícia só no rascunho',
    );
    assert.notEqual(
      (await publicContent())?.content.schoolName,
      'Escola fictícia só no rascunho',
    );
    assert.equal((await readPreview(null)).status, 401);
    const tampered = pass.slice(0, -1) + (pass.endsWith('A') ? 'B' : 'A');
    assert.equal((await readPreview(tampered)).status, 401);
    // Sair do portal encerra a prévia aberta com aquele passe.
    await fetch(base + '/api/logout', {
      method: 'POST',
      headers: { Origin: base, Cookie: cidaCookie },
    });
    assert.equal((await readPreview(pass)).status, 401);

    // Histórico de publicações não pode ser alterado nem apagado.
    await assert.rejects(
      db.$executeRaw`UPDATE site_content_versions SET kind='PUBLISH' WHERE number=3`,
    );
    await assert.rejects(
      db.$executeRaw`DELETE FROM site_content_versions WHERE number=1`,
    );
    assert.equal(await db.siteContentVersion.count(), 5);
    console.log(
      'OK: conteúdo do site separa rascunho e publicação, restaura versões, publica cursos e projetos só com fotos liberadas e recusa edição concorrente e acesso indevido.',
    );
  } finally {
    await env.close();
  }
}

main().catch(reportTestFailure);
