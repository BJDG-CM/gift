import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { day, expect, gift, seed, test } from './fixtures';

async function typePin(page: import('@playwright/test').Page, pin: string): Promise<void> {
  for (const digit of pin) await page.getByRole('button', { name: digit, exact: true }).click();
}

test('locking the app with a PIN', async ({ page }) => {
  await seed(page, [gift('a')]);
  await page.goto('/#/settings/lock');
  await page.getByRole('switch', { name: '앱 잠금' }).click();
  await typePin(page, '1234');
  await expect(page.getByText('한 번 더 입력하세요')).toBeVisible();
  await expect(page.getByRole('img', { name: '4자리 중 0자리 입력' })).toBeVisible();
  await typePin(page, '1234');
  await expect(page.getByRole('switch', { name: '앱 잠금' })).toBeChecked();

  await page.goto('/#/');
  await page.reload();
  await expect(page.getByText('PIN을 입력하세요')).toBeVisible();
  await expect(page.getByText('기프티콘 a')).toBeHidden();
  await typePin(page, '9999');
  await expect(page.getByText('PIN이 맞지 않아요')).toBeVisible();
  await expect(page.getByRole('img', { name: '4자리 중 0자리 입력' })).toBeVisible();
  await typePin(page, '1234');
  await expect(page.locator('.gift')).toBeVisible();
});

test('wrong PINs lock the keypad, also after a restart', async ({ page }) => {
  await seed(page, [gift('a')]);
  await page.goto('/#/settings/lock');
  await page.getByRole('switch', { name: '앱 잠금' }).click();
  const empty = page.getByRole('img', { name: '4자리 중 0자리 입력' });
  await typePin(page, '1234');
  await expect(empty).toBeVisible();
  await typePin(page, '1234');
  await expect(page.getByRole('switch', { name: '앱 잠금' })).toBeChecked();
  await page.reload();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    await expect(empty).toBeVisible();
    await typePin(page, '0000');
  }
  await expect(page.getByText(/여러 번 틀렸어요/)).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: '1', exact: true })).toBeDisabled();
});

test('backup, reset and restore bring everything back', async ({ page }, info) => {
  await seed(page, [gift('a'), gift('b', { status: 'used', usedAt: 1 })]);
  await page.goto('/#/settings/data');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '파일로 저장' }).click();
  const path = info.outputPath('backup.json');
  await (await download).saveAs(path);
  expect(JSON.parse(await readFile(path, 'utf8')).items).toHaveLength(2);

  await page.getByRole('button', { name: '모든 데이터 지우기' }).click();
  await page.getByRole('button', { name: '계속' }).click();
  await page.getByRole('button', { name: '모두 지우기' }).click();
  await expect(page.getByText('첫 기프티콘을 추가해 보세요')).toBeVisible();

  await page.goto('/#/settings/data');
  const chooser = page.waitForEvent('filechooser');
  await page.locator('.layer:not(.leaving)').getByRole('button', { name: '백업 복원' }).click();
  await (await chooser).setFiles(path);
  await page.getByRole('button', { name: '합치기' }).click();
  await expect(page.getByText('2개 추가, 0개 갱신')).toBeVisible();
  await page.getByRole('button', { name: '뒤로' }).click();
  await page.getByRole('button', { name: '홈' }).click();
  await expect(page.locator('.gift')).toContainText('기프티콘 a');
});

test('a file that is not a backup changes nothing', async ({ page }) => {
  await seed(page, [gift('a')]);
  await page.goto('/#/settings/data');
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: '백업 복원' }).click();
  await (await chooser).setFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
  await expect(page.getByRole('alertdialog')).toContainText('복원할 수 없는 파일이에요');
});

test('categories can be renamed and removed with their gifts', async ({ page }) => {
  await seed(page, [gift('a')]);
  await page.goto('/#/settings/categories');
  await page.getByRole('button', { name: /^카페/ }).click();
  await page.getByRole('menuitem', { name: '이름 변경' }).click();
  await page.getByLabel('카테고리 이름').fill('커피');
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page.getByRole('button', { name: /^커피/ })).toContainText('1');
  await page.getByRole('button', { name: /^커피/ }).click();
  await page.getByRole('menuitem', { name: '삭제' }).click();
  await page.getByRole('button', { name: '삭제', exact: true }).click();
  await expect(page.getByRole('button', { name: /^커피/ })).toHaveCount(0);
  await expect(page.locator('.row', { hasText: '기타' })).toContainText('1');
});

test('theme and accent are remembered', async ({ page }) => {
  await seed(page, [gift('a')]);
  await page.getByRole('button', { name: '설정' }).click();
  await page.getByRole('button', { name: '화면 모드' }).click();
  await page.getByRole('menuitemradio', { name: '다크' }).or(page.getByRole('menuitem', { name: '다크' })).click();
  await page.getByRole('radio', { name: '에메랄드' }).click();
  await expect(page.getByRole('radio', { name: '에메랄드' })).toBeChecked();
  await page.reload();
  const background = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(background).toBe('rgb(0, 0, 0)');
  await expect(page.getByRole('radio', { name: '에메랄드' })).toBeChecked();
});

test('gifts, photos and settings from version 1 are kept', async ({ page }) => {
  const photo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAIAAAACUFjqAAAAEklEQVR4nGP8z4APMOGVHbHSAEEsAROxCnMTAAAAAElFTkSuQmCC';
  await page.addInitScript(({ photo, expiry }) => {
    if (localStorage.getItem('gk_items_v1')) return;
    localStorage.setItem('gk_items_v1', JSON.stringify([
      { id: 'old1', name: '옛날 쿠폰', brand: '스타벅스', category: '카페/음료', expiry, status: 'active', photo, memo: '메모', createdAt: 1, updatedAt: 1 }
    ]));
    localStorage.setItem('gk_settings_v1', JSON.stringify({ notifyTime: '09:30', viewMode: 'list', theme: 0 }));
  }, { photo, expiry: day(40) });
  await page.goto('/');
  await page.getByRole('button', { name: '계속' }).click();
  await page.getByRole('button', { name: /옛날 쿠폰/ }).click();
  await expect(page.getByRole('img', { name: '기프티콘 사진' })).toBeVisible();
  await page.goto('/#/settings/notifications');
  await expect(page.getByLabel('알림 시간')).toHaveValue('09:30');
});

test('a PIN set in version 2 still opens the app', async ({ page }) => {
  // 2.x stored a single SHA-256 round.
  await seed(page, [gift('a')], { lock: { enabled: true, biometric: false, timeout: 0, salt: 'abc', pinHash: createHash('sha256').update('abc:2580').digest('hex') } });
  await expect(page.getByText('PIN을 입력하세요')).toBeVisible();
  await typePin(page, '2580');
  await expect(page.locator('.gift')).toBeVisible();
});
