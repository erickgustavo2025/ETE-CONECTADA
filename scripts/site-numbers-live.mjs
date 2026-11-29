import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import { parseEnrollmentTotals } from '../shared/enrollment-totals.mjs';

export function createSiteNumbersServer({
  enabled,
  siteOrigin,
  portalOrigin,
  interval = 5000,
}) {
  const source = new URL('/api/publico/numeros', portalOrigin);
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 1024 });
  const server = createServer((request, response) => {
    const healthy = request.method === 'GET' && request.url === '/health';
    response
      .writeHead(healthy ? 200 : 404, { 'Cache-Control': 'no-store' })
      .end();
  });
  let lastMessage;
  let loading = false;

  function send(socket, message) {
    if (socket.readyState !== WebSocket.OPEN) return;
    if (socket.bufferedAmount > 8192) {
      socket.terminate();
      return;
    }
    socket.send(message);
  }

  async function refresh() {
    if (!sockets.clients.size || loading) return;
    loading = true;
    try {
      let numbers = null;
      try {
        const response = await fetch(source, {
          redirect: 'error',
          signal: AbortSignal.timeout(3000),
        });
        if (response.ok) numbers = parseEnrollmentTotals(await response.json());
      } catch {
        // O site volta à referência publicada enquanto a consulta estiver indisponível.
      }
      const message = JSON.stringify({ numbers });
      if (message !== lastMessage) {
        lastMessage = message;
        for (const socket of sockets.clients) send(socket, message);
      }
    } finally {
      loading = false;
    }
  }

  server.on('upgrade', (request, socket, head) => {
    if (
      !enabled ||
      request.url !== '/numeros-ao-vivo' ||
      request.headers.origin !== siteOrigin
    ) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      return;
    }
    if (sockets.clients.size >= 512) {
      socket.end(
        'HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n',
      );
      return;
    }
    sockets.handleUpgrade(request, socket, head, (client) =>
      sockets.emit('connection', client),
    );
  });

  const alive = new WeakSet();
  sockets.on('connection', (socket) => {
    alive.add(socket);
    socket.on('error', () => socket.terminate());
    socket.on('pong', () => alive.add(socket));
    socket.on('message', () => socket.close(1008));
    if (lastMessage) send(socket, lastMessage);
  });

  const updates = setInterval(() => void refresh(), interval);
  const heartbeat = setInterval(() => {
    for (const socket of sockets.clients) {
      if (!alive.delete(socket)) socket.terminate();
      else socket.ping();
    }
  }, 30000);
  server.on('close', () => {
    clearInterval(updates);
    clearInterval(heartbeat);
  });

  return {
    server,
    close() {
      for (const socket of sockets.clients) socket.terminate();
      sockets.close();
      server.close();
    },
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const service = createSiteNumbersServer({
    enabled: process.env.PUBLIC_SCHOOL_NUMBERS_ENABLED === 'true',
    siteOrigin: new URL(process.env.SITE_PUBLIC_URL).origin,
    portalOrigin: process.env.PORTAL_INTERNAL_URL,
  });
  service.server.listen(
    Number(process.env.PORT || 3000),
    process.env.HOSTNAME || '127.0.0.1',
  );
  process.once('SIGTERM', () => service.close());
  process.once('SIGINT', () => service.close());
}
