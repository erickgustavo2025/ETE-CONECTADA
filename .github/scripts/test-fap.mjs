import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { request } from 'node:https';

const portal = 'https://portal.ete.localhost:3444';
const mailbox = 'http://127.0.0.1:8025';
const ca = readFileSync('tasks/fap-ghcr/ca.pem');

async function call(url, status, { data, cookie } = {}) {
  const response = await new Promise((resolve, reject) => {
    const req = request(
      url,
      {
        ca,
        lookup: (_host, options, done) =>
          options.all
            ? done(null, [{ address: '127.0.0.1', family: 4 }])
            : done(null, '127.0.0.1', 4),
        signal: AbortSignal.timeout(12000),
        method: data ? 'POST' : 'GET',
        headers: {
          ...(data && { Origin: portal, 'Content-Type': 'application/json' }),
          ...(cookie && { Cookie: cookie }),
        },
      },
      (response) => {
        let body = '';
        response.setEncoding('utf8');
        response.on('data', (chunk) => (body += chunk));
        response.on('end', () => resolve({ response, body }));
        response.on('error', reject);
      },
    );
    req.on('error', reject);
    req.end(data && JSON.stringify(data));
  });
  assert.equal(response.response.statusCode, status, new URL(url).pathname);
  return response;
}

async function emailToken(recipient, path) {
  const response = await fetch(mailbox + '/api/v1/message/latest', {
    signal: AbortSignal.timeout(5000),
  });
  assert.equal(response.status, 200, 'O e-mail chegou à caixa local');
  const message = await response.json();
  assert.ok(message.To.some(({ Address }) => Address === recipient));
  const href = message.HTML.match(/href="([^"]+)"/)?.[1];
  assert.ok(href, 'O e-mail trouxe um link');
  const url = new URL(href);
  assert.equal(url.origin, portal);
  assert.equal(url.pathname, path);
  await call(url, 200);
  const token =
    url.searchParams.get('token') ??
    new URLSearchParams(url.hash.slice(1)).get('token');
  assert.ok(token, 'O link trouxe o código de confirmação');
  return token;
}

async function login(identifier, password) {
  const { response } = await call(portal + '/api/login', 200, {
    data: { identifier, password },
  });
  const [cookie] = response.headers['set-cookie'] ?? [];
  assert.ok(cookie && /;\s*Secure\b/i.test(cookie), 'Sessão exige HTTPS');
  return cookie.split(';')[0];
}

const site = 'https://site.ete.localhost:3443';
const home = await call(site, 200);
assert.ok(
  home.body.includes(`href="${portal}/login"`),
  'O site abre o login do portal local',
);
assert.ok(
  home.body.includes(`href="${portal}/cadastro"`),
  'O site abre o primeiro acesso local',
);
await call(site + '/estrutura/espaco-cria', 200);
await call(portal + '/cadastro', 200);
const database = execFileSync('bash', ['scripts/fap-local.sh', 'banco'], {
  input: 'SELECT current_database();\n',
  encoding: 'utf8',
  timeout: 12000,
});
assert.match(database, /\bete_test_fap\b/);

const staff = 'secretaria.fap@example.invalid';
const staffPassword = randomBytes(24).toString('base64url');
await call(portal + '/api/password-reset/confirm', 200, {
  data: {
    token: await emailToken(staff, '/redefinir-senha'),
    password: staffPassword,
    confirmPassword: staffPassword,
  },
});
const staffCookie = await login(staff, staffPassword);
await call(portal + '/secretaria/historico', 200, { cookie: staffCookie });

const identity = {
  schoolRegistration: '9900301',
  birthDate: '2008-01-15',
  parentName: 'Clara Martins Prado',
};
const check = await call(portal + '/api/registration/check', 200, {
  data: identity,
});
assert.equal(JSON.parse(check.body).result, 'eligible');
const student = 'devops-01@example.invalid';
const password = randomBytes(24).toString('base64url');
const registration = await call(portal + '/api/registration/start', 200, {
  data: {
    ...identity,
    cpf: '99999030106',
    email: student,
    password,
    confirmPassword: password,
  },
});
assert.deepEqual(JSON.parse(registration.body), { result: 'email_sent' });
await call(portal + '/api/registration/verify', 200, {
  data: { token: await emailToken(student, '/confirmar-email') },
});
const studentCookie = await login(student, password);
await call(portal + '/api/declaracao/solicitacoes', 200, {
  cookie: studentCookie,
});
await call(portal + '/api/secretaria/documentos/busca', 403, {
  cookie: studentCookie,
  data: {},
});
console.log(
  'Site e portal HTTPS, convite da secretaria e cadastro de aluno pelo SMTP local conferidos.',
);

for (const action of ['parar', 'subir']) {
  execFileSync('bash', ['scripts/fap-local.sh', action], {
    stdio: 'inherit',
    timeout: 180_000,
  });
}
await login(staff, staffPassword);
await login(student, password);
console.log('Contas da secretaria e do aluno preservadas após reiniciar.');
