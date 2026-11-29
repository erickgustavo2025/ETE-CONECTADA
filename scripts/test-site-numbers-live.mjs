import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import WebSocket from 'ws';
import { createSiteNumbersServer } from './site-numbers-live.mjs';

const listen = async (server) => {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return `127.0.0.1:${server.address().port}`;
};
const siteOrigin = 'https://site.example.invalid';
let totals = { integrado: 1, subsequente: 1, total: 1 };
const upstream = createServer((_request, response) => {
  response.statusCode = totals ? 200 : 503;
  response.end(JSON.stringify(totals));
});
const portal = await listen(upstream);
const service = createSiteNumbersServer({
  enabled: true,
  siteOrigin,
  portalOrigin: `http://${portal}`,
  interval: 25,
});
const socketUrl = `ws://${await listen(service.server)}/numeros-ao-vivo`;

function receive(socket) {
  return once(socket, 'message', { signal: AbortSignal.timeout(4000) }).then(
    ([payload]) => JSON.parse(payload.toString()),
  );
}

try {
  const denied = new WebSocket(socketUrl, {
    origin: 'https://outra.example.invalid',
  });
  const [denial] = await once(denied, 'error');
  assert.match(denial.message, /403/);
  const socket = new WebSocket(socketUrl, { origin: siteOrigin });
  assert.deepEqual(await receive(socket), { numbers: totals });
  totals = { integrado: 2, subsequente: 1, total: 2 };
  assert.deepEqual(await receive(socket), { numbers: totals });
  totals = null;
  assert.deepEqual(await receive(socket), { numbers: null });
  socket.close();
  await once(socket, 'close');
  console.log(
    'OK: atualização WebSocket, recusa de outra origem e sinalização de indisponibilidade.',
  );
} finally {
  service.close();
  upstream.close();
}
