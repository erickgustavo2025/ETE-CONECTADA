/* global __ENV */
// O teste só fala com o laboratório: os nomes apontam para o proxy local e
// qualquer outro endereço faz o k6 parar antes da primeira visita.
export const site = __ENV.CARGA_SITE || 'https://site.ete.localhost:3443';
export const portal = __ENV.CARGA_PORTAL || 'https://portal.ete.localhost:3444';

for (const address of [site, portal]) {
  if (!/^https:\/\/(site|portal)\.ete\.localhost:\d+$/.test(address))
    throw new Error(
      'O teste de carga só roda no laboratório local, nunca no site da escola.',
    );
}

export const hosts = {
  'site.ete.localhost:3443': '127.0.0.1:8443',
  'portal.ete.localhost:3444': '127.0.0.1:8444',
};

const profiles = {
  // Só confirma que o roteiro funciona.
  leve: [{ duration: '15s', target: 3 }],
  // Uma turma inteira usando ao mesmo tempo.
  turma: [
    { duration: '20s', target: 40 },
    { duration: '60s', target: 40 },
    { duration: '10s', target: 0 },
  ],
  // Sobe em degraus para achar onde a resposta começa a piorar.
  pico: [
    { duration: '20s', target: 50 },
    { duration: '30s', target: 100 },
    { duration: '30s', target: 200 },
    { duration: '30s', target: 200 },
    { duration: '10s', target: 0 },
  ],
  // Só na emissão, que define sozinha a quantidade de alunos.
  escola: [],
};

export const profile = __ENV.CARGA_PERFIL || 'turma';
if (!Object.hasOwn(profiles, profile))
  throw new Error('Escolha o perfil leve, turma, pico ou escola.');
export const stages = profiles[profile];
