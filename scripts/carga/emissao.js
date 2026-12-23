/* global __ENV, __VU */
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter, Rate, Trend } from 'k6/metrics';
import { hosts, portal } from './alvo.js';
import { ms, summary } from './resumo.js';

const students = Number(__ENV.CARGA_ALUNOS);
const password = __ENV.CARGA_SENHA;
if (!Number.isSafeInteger(students) || students < 1 || !password)
  throw new Error('Rode por scripts/carga-local.sh.');

// Os logins entram aos poucos para medir a emissão, não o limite de acesso.
const loginGap = 0.12;
const patience = 25 * 60_000;

const waited = new Trend('emissao_espera', true);
const issued = new Rate('emissao_concluida');
const broken = new Rate('emissao_erro');
const refused = new Counter('emissao_recusada');

export const options = {
  hosts,
  setupTimeout: '10s',
  scenarios: {
    // Cada aluno pede uma declaração, todos no mesmo instante.
    emissao: {
      executor: 'per-vu-iterations',
      vus: students,
      iterations: 1,
      maxDuration: '30m',
    },
  },
  thresholds: {
    emissao_concluida: ['rate==1'],
    emissao_erro: ['rate<0.01'],
    checks: ['rate==1'],
    'http_req_duration{etapa:emissao}': ['p(95)<5000'],
  },
};

// 429 é a proteção do portal funcionando; conta à parte, não como falha.
http.setResponseCallback(http.expectedStatuses(200, 201, 429));

const post = (path, body, step) =>
  http.post(`${portal}${path}`, JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json', Origin: portal },
    tags: { etapa: step },
    timeout: '60s',
    responseType: step === 'arquivo' ? 'binary' : 'text',
  });

// Repete como uma pessoa faria: espera o tempo pedido e tenta outra vez.
function insist(path, body, step) {
  const deadline = Date.now() + patience;
  let errors = 0;
  for (;;) {
    const response = post(path, body, step);
    if (response.status === 200 || response.status === 201) {
      broken.add(false);
      return response;
    }
    if (response.status === 429) refused.add(1);
    else {
      broken.add(true);
      errors++;
      // A resposta do arquivo é binária; as outras trazem o motivo em texto.
      const reason = step === 'arquivo' ? '' : ` ${response.body}`;
      console.error(`${step} respondeu ${response.status}.${reason}`);
    }
    // Erro que se repete não é fila: insistir só esconderia o problema.
    if (errors >= 5 || Date.now() > deadline) return response;
    const pause =
      response.status === 429 ? Number(response.headers['Retry-After']) : 2;
    sleep(pause + Math.random() * 3);
  }
}

export const setup = () => ({
  start: Date.now() + (students * loginGap + 10) * 1000,
});

export default function student({ start }) {
  const number = String(__VU).padStart(4, '0');
  const suffix = number.padStart(12, '0');
  sleep(__VU * loginGap);
  const login = post(
    '/api/login',
    { identifier: `carga-${number}@example.invalid`, password },
    'login',
  );
  if (!check(login, { 'aluno entrou': (r) => r.status === 200 })) {
    console.error(`Login do aluno ${number} respondeu ${login.status}.`);
    issued.add(false);
    return;
  }
  sleep(Math.max(0, start - Date.now()) / 1000);

  const request = {
    enrollmentId: `00000000-0000-4000-8000-${suffix}`,
    requestKey: `10000000-0000-4000-8000-${suffix}`,
  };
  const clicked = Date.now();
  const response = insist('/api/declaracao/solicitacoes', request, 'emissao');
  const documentId =
    response.status < 300 ? response.json('request.document.id') : null;
  issued.add(Boolean(documentId));
  if (!documentId) return;
  waited.add(Date.now() - clicked);

  // Um em cada dez clica de novo: precisa receber a mesma declaração.
  if (__VU % 10 === 1) {
    const again = insist('/api/declaracao/solicitacoes', request, 'repeticao');
    check(again, {
      'clique repetido não emite outra': (r) =>
        r.status === 200 && r.json('request.document.id') === documentId,
    });
  }

  const file = insist('/api/declaracao/arquivo', { documentId }, 'arquivo');
  check(file, {
    'PDF abriu': (r) =>
      r.status === 200 &&
      String.fromCharCode(...new Uint8Array(r.body.slice(0, 5))) === '%PDF-',
  });
}

export function handleSummary(data) {
  const wait = data.metrics.emissao_espera?.values ?? {};
  const done = data.metrics.emissao_concluida?.values ?? {};
  const errors = data.metrics.emissao_erro?.values ?? {};
  return summary('emissao', data, [
    `Alunos com a declaração em mãos: ${done.passes ?? 0} de ${students}`,
    `Do clique até a declaração: metade em até ${ms(wait.med)}, 95% em até ${ms(wait['p(95)'])}, pior ${ms(wait.max)}`,
    `Pedidos adiados pelo limite do portal (429): ${data.metrics.emissao_recusada?.values.count ?? 0}`,
    `Pedidos com erro: ${errors.passes ?? 0}`,
  ]);
}
