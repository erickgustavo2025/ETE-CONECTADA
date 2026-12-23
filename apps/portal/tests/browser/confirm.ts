import { expect, type Locator, type Page } from '@playwright/test';

// Responde à janela de confirmação do portal só pelo teclado. Ela abre com o
// foco em "Cancelar"; o botão que confirma é o seguinte.
export async function answerWithKeyboard(
  page: Page,
  trigger: Locator,
  accept: boolean,
) {
  await trigger.press('Enter');
  const question = page.getByRole('alertdialog');
  await expect(
    question.getByRole('button', { name: 'Cancelar' }),
  ).toBeFocused();
  if (accept) {
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
  } else await page.keyboard.press('Escape');
  await expect(question).toHaveCount(0);
}
