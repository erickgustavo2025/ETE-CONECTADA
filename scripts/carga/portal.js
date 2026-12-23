/* global __ENV, __VU */
import http from 'k6/http';
import { check, sleep } from 'k6';
import exec from 'k6/execution';
import { hosts, portal, stages } from './alvo.js';
import { summary } from './resumo.js';

const accounts = Number(__ENV.CARGA_ALUNOS);
const password = __ENV.CARGA_SENHA;
if (!Number.isSafeInteger(accounts) || accounts < 1 || !password)
  throw new Error('Rode por scripts/carga-local.sh.');

// Cada pessoa entra uma vez e reutiliza a sessão, como no navegador.
export const options = {
  hosts,
  stages,
  noCookiesReset: true,
  thresholds: {
    http_req_failed: ['rate<0.01'],
    'http_req_duration{etapa:login}': ['p(95)<3000'],
    'http_req_duration{etapa:pagina}': ['p(95)<1000'],
    checks: ['rate>0.99'],
  },
};

let signedIn = false;

function signIn() {
  const student = String(((__VU - 1) % accounts) + 1).padStart(4, '0');
  const response = http.post(
    `${portal}/api/login`,
    JSON.stringify({
      identifier: `carga-${student}@example.invalid`,
      password,
    }),
    {
      headers: { 'Content-Type': 'application/json', Origin: portal },
      tags: { etapa: 'login' },
    },
  );
  signedIn = check(response, { 'aluno entrou': (r) => r.status === 200 });
  return signedIn;
}

function open(path, name, text) {
  const response = http.get(`${portal}${path}`, {
    tags: { etapa: 'pagina' },
    // Sem isto, uma sessão perdida viraria um 200 da página de login.
    redirects: 0,
  });
  check(response, {
    [name]: (r) => r.status === 200 && r.body.includes(text),
  });
  sleep(1 + Math.random() * 2);
}

export default function student() {
  if (!signedIn && !signIn()) {
    sleep(5);
    if (exec.vu.iterationInScenario > 3) exec.test.abort('Login não funciona.');
    return;
  }
  open('/', 'início do aluno abriu', 'Aluno Fictício Carga');
  open('/declaracao', 'declaração abriu', 'Declaração de vínculo');
}

export const handleSummary = (data) => summary('portal', data);
