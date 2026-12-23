import { test, expect } from '@playwright/test';

// Bootstrap smoke test only. Update once the real editor replaces this screen.
test('shows the explicit scaffold status', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'VFX Studio' })).toBeVisible();
  await expect(page.getByText('Estrutura inicial — editor ainda não implementado.')).toBeVisible();
});
