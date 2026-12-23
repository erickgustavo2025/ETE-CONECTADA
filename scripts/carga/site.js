import http from 'k6/http';
import { check, sleep } from 'k6';
import { hosts, site, stages } from './alvo.js';
import { summary } from './resumo.js';

// Visitante: abre a página inicial, a logo e um espaço da escola.
export const options = {
  hosts,
  stages,
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<1000'],
    checks: ['rate>0.99'],
  },
};

export default function visitor() {
  const home = http.get(`${site}/`);
  check(home, {
    'página inicial abriu': (r) => r.status === 200,
    'página inicial traz o portal': (r) =>
      r.status === 200 && r.body.includes('/login"'),
  });
  http.get(`${site}/images/ete-conectada-light.svg`);
  sleep(1 + Math.random() * 2);

  const space = http.get(`${site}/estrutura/espaco-cria`);
  check(space, { 'página do espaço abriu': (r) => r.status === 200 });
  sleep(1 + Math.random() * 2);
}

export const handleSummary = (data) => summary('site', data);
