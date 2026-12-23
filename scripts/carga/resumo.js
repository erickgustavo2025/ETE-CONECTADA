import { profile } from './alvo.js';

export const ms = (value) => `${Math.round(value ?? 0)} ms`;

export function summary(name, data, extra = []) {
  const metric = (key) => data.metrics[key]?.values ?? {};
  const requests = metric('http_reqs');
  const time = metric('http_req_duration');
  const failed = metric('http_req_failed').rate ?? 0;
  const checks = metric('checks');
  const passed = Object.values(data.metrics).every((item) =>
    Object.values(item.thresholds ?? {}).every(({ ok }) => ok),
  );
  const lines = [
    '',
    `Teste: ${name} (perfil ${profile})`,
    `Pessoas ao mesmo tempo: até ${metric('vus_max').max ?? 0}`,
    `Visitas: ${requests.count ?? 0} (${(requests.rate ?? 0).toFixed(1)} por segundo)`,
    `Tempo de resposta: metade em até ${ms(time.med)}, 95% em até ${ms(time['p(95)'])}, pior ${ms(time.max)}`,
    `Falhas: ${(failed * 100).toFixed(2)}%`,
    `Conferências certas: ${((checks.rate ?? 0) * 100).toFixed(2)}%`,
    ...extra,
    `Resultado: ${passed ? 'dentro das metas' : 'FORA DAS METAS'}`,
    '',
  ];
  return {
    stdout: lines.join('\n'),
    [`/resultados/${name}-${profile}.json`]: JSON.stringify(data, null, 2),
  };
}
