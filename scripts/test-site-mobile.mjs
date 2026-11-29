import assert from 'node:assert/strict';
import { devices, expect, webkit } from '@playwright/test';

const origin = new URL(process.env.CONTAINER_SITE_URL);
assert.equal(origin.protocol, 'http:');
assert.equal(origin.hostname, '127.0.0.1');
assert.ok(origin.port);

const browser = await webkit.launch();
try {
  for (const name of ['iPhone SE', 'iPhone 13']) {
    const context = await browser.newContext({
      ...devices[name],
      reducedMotion: 'reduce',
    });
    try {
      const page = await context.newPage();
      // O conteúdo do mapa vem de outro serviço. Aqui a verificação é da página.
      await page.route('https://www.openstreetmap.org/**', (route) =>
        route.fulfill({
          contentType: 'text/html',
          body: '<title>Mapa</title>',
        }),
      );
      await page.goto(origin.href, { waitUntil: 'load' });
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      const numbers = page.getByRole('region', { name: 'A escola em números' });
      await expect(numbers).toContainText('811matrículas em out/2026');
      await expect(numbers).toContainText('503no Integrado');
      await expect(numbers).toContainText('308no Subsequente');
      const fitsViewport = () =>
        page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth + 1,
        );
      expect(await fitsViewport()).toBe(true);
      await expect(
        page.getByRole('button', { name: 'Reproduzir vídeo de fundo' }),
      ).toBeVisible();
      const courses = page.locator('#cursos');
      await courses.getByRole('tab', { name: 'Subsequente' }).click();
      await expect(
        courses.getByRole('heading', { name: 'Enfermagem', exact: true }),
      ).toBeVisible();
      await page.getByRole('link', { name: /Espaço Cria/ }).click();
      await expect(
        page.getByRole('heading', {
          name: 'Espaço Cria',
          exact: true,
          level: 1,
        }),
      ).toBeVisible();
      expect(await fitsViewport()).toBe(true);
      console.log(
        `OK: WebKit ${name}, abas, detalhe do espaço e largura da tela.`,
      );
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
