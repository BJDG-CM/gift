import { day, expect, gift, seed, test } from './fixtures';

test('first launch, then adding a gift by hand', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '시작하기' }).click();
  await page.getByRole('main').waitFor({ state: 'detached' });
  await page.getByRole('button', { name: '기프티콘 추가' }).first().click();
  await page.getByRole('button', { name: '직접 입력' }).click();

  await page.getByRole('button', { name: '추가', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('이름을 입력해 주세요.');

  await page.getByLabel('이름').fill('아이스 아메리카노');
  await page.getByLabel('브랜드').fill('스타');
  await page.getByRole('button', { name: '스타벅스' }).click();
  await expect(page.getByRole('button', { name: '카테고리' })).toContainText('카페');
  await page.getByLabel('유효기간').fill(day(3));
  await page.getByLabel('바코드').fill('9800 1234 5678');
  await page.getByRole('button', { name: '추가', exact: true }).click();

  await expect(page.locator('.pass-strip')).toContainText('아이스 아메리카노');
  await expect(page.locator('.pass-strip')).toContainText('3일 남음');
  await page.reload();
  await expect(page.locator('.pass-strip')).toContainText('아이스 아메리카노');
});

test('using a gift in a store and taking it back', async ({ page }) => {
  await seed(page, [gift('a')]);
  await page.getByRole('button', { name: /기프티콘 a/ }).click();
  await page.getByRole('button', { name: '매장에서 사용' }).click();
  const present = page.getByRole('region', { name: '매장에서 사용' });
  await expect(present.getByRole('img', { name: '바코드' })).toBeVisible();
  await expect(present).toContainText('9800 1234 5678');
  await present.getByRole('button', { name: '사용 완료' }).click();
  await expect(present).toBeHidden();
  await page.getByRole('button', { name: '실행 취소' }).click();
  await expect(page.getByRole('button', { name: '매장에서 사용' })).toBeVisible();
});

test('barcode modules are whole device pixels wide', async ({ page }) => {
  await seed(page, [gift('a')]);
  await page.goto('/#/present/a');
  const svg = page.locator('.present svg.code');
  const [width, modules] = await svg.evaluate((node: SVGSVGElement) => [node.getBoundingClientRect().width, node.viewBox.baseVal.width]);
  expect((width! / modules!) % 1).toBeCloseTo(0, 5);
  await page.getByRole('button', { name: '바코드 돌리기' }).click();
  const tall = await svg.evaluate(node => node.getBoundingClientRect());
  expect(tall.height).toBeGreaterThan(width!);
});

test('spending part of an amount card', async ({ page }) => {
  await seed(page, [gift('a', { kind: 'amount', price: 10000, balance: 10000 })]);
  await page.goto('/#/item/a');
  await page.getByRole('button', { name: '금액 기록' }).click();
  const field = page.getByRole('textbox', { name: '사용한 금액' });
  await field.fill('12000');
  await expect(page.getByRole('button', { name: '기록', exact: true })).toBeDisabled();
  await field.fill('3500');
  await page.getByRole('button', { name: '기록', exact: true }).click();
  await expect(page.locator('.balance')).toContainText('6,500원');
  await page.getByRole('button', { name: '3,500원 기록 삭제' }).click();
  await page.getByRole('button', { name: '삭제', exact: true }).click();
  await expect(page.locator('.balance')).toContainText('10,000원 / 10,000원');
});

test('editing asks before throwing changes away', async ({ page }) => {
  await seed(page, [gift('a')]);
  await page.goto('/#/item/a');
  await page.locator('.layer.push').getByRole('button', { name: '더 보기' }).click();
  await page.getByRole('menuitem', { name: '편집' }).click();
  await expect(page.getByRole('button', { name: '저장' })).toBeDisabled();
  await page.getByLabel('이름').fill('새 이름');
  await page.getByRole('button', { name: '취소' }).click();
  await page.getByRole('button', { name: '계속 편집' }).click();
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page.getByRole('heading', { name: '새 이름' })).toBeVisible();
});

test('selecting several gifts, deleting and restoring', async ({ page }) => {
  await seed(page, [gift('a'), gift('b'), gift('c')]);
  await page.getByRole('button', { name: '더 보기' }).click();
  await page.getByRole('menuitem', { name: '선택' }).click();
  await page.getByRole('button', { name: /기프티콘 a/ }).click();
  await page.getByRole('button', { name: /기프티콘 b/ }).click();
  await page.getByRole('button', { name: '삭제' }).click();
  await expect(page.locator('.gift')).toHaveCount(1);
  await page.goto('/#/trash');
  await page.getByRole('button', { name: '기프티콘 a 메뉴' }).click();
  await page.getByRole('menuitem', { name: '복원' }).click();
  await expect(page.locator('.layer.push .gift')).toHaveCount(1);
  await page.getByRole('button', { name: '뒤로' }).click();
  await expect(page.locator('.root .gift')).toHaveCount(2);
});

test('searching by brand, memo and barcode', async ({ page }) => {
  await seed(page, [gift('a', { memo: '생일 선물' }), gift('b', { barcode: { value: '777', format: 'CODE128' } })]);
  await page.getByRole('button', { name: '검색' }).click();
  await page.getByLabel('기프티콘 검색').fill('스타벅스 생일');
  await expect(page.locator('.gift')).toHaveCount(1);
  await page.getByLabel('기프티콘 검색').fill('777');
  await expect(page.locator('.gift')).toContainText('기프티콘 b');
  await page.getByLabel('기프티콘 검색').fill('없는 것');
  await expect(page.getByText('결과 없음')).toBeVisible();
});

test('expired gifts move to the archive', async ({ page }) => {
  await seed(page, [gift('a', { expiry: day(-1) })]);
  await page.getByRole('button', { name: '보관함' }).click();
  await page.getByRole('radio', { name: '만료' }).click();
  await expect(page.locator('.gift')).toContainText('기프티콘 a');
});

test('adding a photo shares it with the saved gift', async ({ page }) => {
  await seed(page, []);
  await page.goto('/#/add');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAIAAAACUFjqAAAAEklEQVR4nGP8z4APMOGVHbHSAEEsAROxCnMTAAAAAElFTkSuQmCC', 'base64');
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /사진 선택/ }).click();
  await (await chooser).setFiles([1, 2].map(index => ({ name: `${index}.png`, mimeType: 'image/png', buffer: png })));
  await expect(page.getByRole('heading', { name: '2개' })).toBeVisible();
  await page.getByRole('button', { name: /이름 없음/ }).first().click();
  await page.getByLabel('이름').fill('사진 쿠폰');
  await page.getByRole('button', { name: '3개월' }).click();
  await page.getByRole('button', { name: '완료' }).click();
  await page.getByRole('button', { name: '1개 추가' }).click();
  await page.getByRole('button', { name: '추가', exact: true }).click();
  await page.locator('.root .gift', { hasText: '사진 쿠폰' }).click();
  await expect(page.getByRole('img', { name: '기프티콘 사진' })).toBeVisible();
});
