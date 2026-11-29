import assert from 'node:assert/strict';
import {
  cancelledBackgroundVideo,
  cancelledEntryPrefetch,
} from './browser-resource.mjs';
const origin = 'https://portal.example.invalid:8443';
const prefetch = {
  error: 'net::ERR_ABORTED',
  type: 'fetch',
  method: 'GET',
  headers: { 'next-router-prefetch': '1', rsc: '1' },
  url: `${origin}/cadastro?_rsc=fixture`,
};
assert.equal(cancelledEntryPrefetch(prefetch, origin), true);
assert.equal(
  cancelledEntryPrefetch(
    { ...prefetch, url: `${origin}/recuperar-acesso` },
    origin,
  ),
  true,
);
for (const change of [
  { error: 'net::ERR_NETWORK_CHANGED' },
  { error: 'net::ERR_CONNECTION_REFUSED' },
  { type: 'image' },
  { type: 'script' },
  { type: 'document' },
  { method: 'POST' },
  { headers: {} },
  { headers: { rsc: '1' } },
  { headers: { 'next-router-prefetch': '1' } },
  { url: `${origin}/_next/image` },
  { url: `${origin}/api/login` },
  { url: 'https://other.example.invalid/cadastro' },
])
  assert.equal(
    cancelledEntryPrefetch({ ...prefetch, ...change }, origin),
    false,
  );
const site = 'https://site.example.invalid:8443';
const video = {
  error: 'net::ERR_ABORTED',
  type: 'media',
  method: 'GET',
  url: `${site}/video/drone-720.mp4`,
};
assert.equal(cancelledBackgroundVideo(video, site), true);
assert.equal(
  cancelledBackgroundVideo(
    { ...video, url: `${site}/video/drone-480.mp4` },
    site,
  ),
  true,
);
for (const change of [
  { error: 'net::ERR_CONNECTION_REFUSED' },
  { error: 'net::ERR_FILE_NOT_FOUND' },
  { type: 'image' },
  { type: 'document' },
  { method: 'POST' },
  { url: `${site}/video/outro.mp4` },
  { url: `${site}/video/drone-poster.jpg` },
  { url: `${site}/_next/static/chunk.js` },
  { url: 'https://other.example.invalid/video/drone-720.mp4' },
])
  assert.equal(cancelledBackgroundVideo({ ...video, ...change }, site), false);
console.log(
  'OK: só cancelamento de prefetch RSC das entradas públicas e do vídeo de fundo do site é classificado; recursos reais e demais falhas continuam recusados.',
);
