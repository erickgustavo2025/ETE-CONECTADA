import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

// EC-153: sobe o site (next dev em apps/site) apontando para o portal de
// teste, para conferir de ponta a ponta o que a secretaria publica.
async function freePort() {
  return new Promise<number>((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      server.close((error) => (error ? reject(error) : resolve(port)));
    });
  });
}

export async function openTestSite(portalBase: string) {
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const require = createRequire(import.meta.url);
  const env = { ...process.env };
  for (const key of Object.keys(env))
    if (
      key.startsWith('TEST_DATABASE_') ||
      key.startsWith('PG') ||
      key === 'DATABASE_URL' ||
      key === 'DIRECT_URL'
    )
      delete env[key];
  const child = spawn(
    process.execPath,
    [
      require.resolve('next/dist/bin/next'),
      'dev',
      '--webpack',
      '--hostname',
      '127.0.0.1',
      '--port',
      String(port),
    ],
    {
      cwd: fileURLToPath(new URL('../../site/', import.meta.url)),
      detached: true,
      env: {
        ...env,
        NODE_ENV: 'development',
        PORTAL_INTERNAL_URL: portalBase,
        PORTAL_LOGIN_URL: portalBase + '/login',
        SITE_PUBLIC_URL: base,
        PUBLIC_SCHOOL_NUMBERS_ENABLED: 'false',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  child.stderr?.resume();
  const stop = () => {
    try {
      if (child.pid) process.kill(-child.pid, 'SIGTERM');
    } catch {
      // Já terminou.
    }
  };
  try {
    await new Promise<void>((resolve, reject) => {
      let output = '';
      const timeout = setTimeout(
        () => reject(new Error('Site de teste não iniciou em 90 segundos.')),
        90_000,
      );
      child.stdout?.on('data', (chunk: Buffer) => {
        output = (output + chunk.toString()).slice(-2048);
        if (/Ready in/.test(output)) {
          clearTimeout(timeout);
          child.stdout?.resume();
          resolve();
        }
      });
      child.once('exit', () => {
        clearTimeout(timeout);
        reject(new Error('Site de teste encerrou antes de iniciar.'));
      });
    });
  } catch (error) {
    stop();
    throw error;
  }
  return { base, close: stop };
}
