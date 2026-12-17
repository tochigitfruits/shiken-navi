// 公開中のページ（GitHub Pages）を開いて、表示と例題が動くかを確かめる
const { test, expect, freshGoto, checkServedFiles } = require('./harness');
const ROOT = require('path').resolve(__dirname, '..', '..');
test.use({ siteOrigin: 'https://tochigitfruits.github.io' });

const URLS = [
  { name: '一般版', url: 'https://tochigitfruits.github.io/shiken-navi/' },
  { name: '生物工学版', url: 'https://tochigitfruits.github.io/shiken-navi/bio/' },
];
for (const u of URLS) {
  test(`公開ページ：${u.name}`, async ({ page, watch }) => {
    const res = await page.goto(u.url, { waitUntil: 'load' });
    expect(res && res.status(), '公開ページが開ける').toBeLessThan(400);
    await checkServedFiles(page, watch, ROOT);
    await expect(page).toHaveTitle(/試験設計ナビ/);
    await page.locator('#tosChk').check();
    await page.locator('#tosGo').click();
    await freshGoto(page, u.url + '#detail');
    await expect(page.locator('body')).toHaveClass(/\bv-detail\b/, { timeout: 10000 });
    const b = page.locator('#presets button[data-k]').first();
    watch.st.action = '最初の例題を押した';
    await b.click();
    await expect.poll(() => page.locator('#out').evaluate(e => e.innerText.trim().length), { message: '例題で結果が出る' }).toBeGreaterThan(50);
  });
}
