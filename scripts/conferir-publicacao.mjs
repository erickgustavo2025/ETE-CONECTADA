// Conferência rápida depois de um deploy: uma visita a cada endereço, sem carga
// e sem entrar em conta. Uso:
//   node scripts/conferir-publicacao.mjs <site> <portal> [painel]
const [site, portal, panel, extra] = process.argv.slice(2);

function origin(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.origin !== value.replace(/\/$/, ''))
    throw new Error();
  return url.origin;
}

let origins;
try {
  if (extra !== undefined) throw new Error();
  origins = {
    site: origin(site),
    portal: origin(portal),
    panel: panel === undefined ? null : origin(panel),
  };
} catch {
  console.error(
    'Use: node scripts/conferir-publicacao.mjs https://<site> https://<portal> [https://<painel>]',
  );
  process.exit(2);
}

const visits = [
  ['Site: página inicial', `${origins.site}/`, 'ETE'],
  ['Site: arquivos', `${origins.site}/images/ete-conectada-light.svg`, '<svg'],
  ['Portal: login', `${origins.portal}/login`, 'Portal'],
  // Esta rota responde 503 quando o banco falha.
  [
    'Portal: banco',
    `${origins.portal}/api/publico/manutencao`,
    '"enabled":false',
  ],
];
if (origins.panel)
  visits.push([
    'Painel: Grafana',
    `${origins.panel}/api/health`,
    '"database": "ok"',
  ]);

let failures = 0;
for (const [name, url, expected] of visits) {
  const start = performance.now();
  let problem = null;
  try {
    const response = await fetch(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(20_000),
    });
    const body = await response.text();
    if (response.status !== 200) problem = `resposta ${response.status}`;
    else if (!body.includes(expected)) problem = 'conteúdo inesperado';
  } catch (error) {
    problem = error.name === 'TimeoutError' ? 'sem resposta' : 'sem conexão';
  }
  const time = `${Math.round(performance.now() - start)} ms`;
  if (problem) failures++;
  console.log(`${problem ? 'FALHOU' : 'OK    '} ${name} (${problem ?? time})`);
}
if (failures) {
  console.error(`${failures} de ${visits.length} conferências falharam.`);
  process.exitCode = 1;
}
