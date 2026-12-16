// 試験設計ナビ（一般版 / と 生物工学版 /bio/）をリポジトリの中身で開いて確かめる
const { test, expect, explore, freshGoto } = require('./harness');

const PAGES = [
  { name: '一般版', path: '/', views: ['guide', 'detail'] },
  { name: '生物工学版', path: '/bio/', views: ['guide', 'detail', 'doc'] },
];
// 最初の画面に戻る・入力を消す・ファイルを開く部品は、続けて押すと調べる範囲が狭くなるので押さない
const SKIP = ['#goHome', '#backEntry', '#backGuide', '#docBack', '#clearAll', '#reset', '[data-file="open"]', '#designFileIn'];
const viewOf = page => page.evaluate(() => (document.body.className.match(/\bv-[a-z]+/) || ['?'])[0]);

async function accept(page) {
  const chk = page.locator('#tosChk');
  await expect(chk, '使う前の確認（了承）が表示される').toBeVisible({ timeout: 15000 });
  await chk.check();
  await page.locator('#tosGo').click();
  await expect(page.locator('body'), '了承すると使い始められる').not.toHaveClass(/tos-wait/);
}
async function openView(page, p, view) {
  await freshGoto(page, p.path);
  await accept(page);
  await freshGoto(page, `${p.path}#${view}`);
  await expect(page.locator('body'), `#${view} の画面が開く`).toHaveClass(new RegExp(`\\bv-${view}\\b`), { timeout: 10000 });
}

for (const p of PAGES) {
  test.describe(`試験設計ナビ（${p.name}）`, () => {
    test(`${p.name}：最初の画面と了承`, async ({ page, watch }) => {
      await freshGoto(page, p.path);
      await expect(page).toHaveTitle(/試験設計ナビ/);
      await accept(page);
      await expect(page.locator('body')).toHaveClass(/\bv-entry\b/);
      await explore(page, watch, { name: '最初の画面', skip: SKIP, maxClicks: 20, stateKey: viewOf,
        restore: async pg => { await freshGoto(pg, p.path); } });
    });

    test(`${p.name}：かんたんガイドを進める`, async ({ page, watch }) => {
      await openView(page, p, 'guide');
      // 1画面に1つの質問。押すたびに画面が変わるので、何回かに分けて押していく
      for (let round = 0; round < 10; round++) {
        // ガイドから別の画面に移ったら、ガイドを開き直して続ける（ガイドの進み具合は端末に残る）
        const n = await explore(page, watch, { name: `ガイド（${round + 1}回目）`, skip: SKIP, maxClicks: 8, maxRestores: 3, stateKey: viewOf,
          restore: async pg => { await freshGoto(pg, `${p.path}#guide`); } });
        if (!n || (await viewOf(page)) !== 'v-guide') break;
      }
    });

    test(`${p.name}：詳しい画面で例題をすべて試す`, async ({ page, watch }) => {
      await openView(page, p, 'detail');
      const presets = page.locator('#presets button[data-k]');
      const count = await presets.count();
      expect(count, '例題のボタンがある').toBeGreaterThan(0);
      for (let i = 0; i < count; i++) {
        const b = presets.nth(i);
        const label = ((await b.textContent()) || '').trim();
        watch.st.action = `例題「${label}」を押した`;
        await b.click();
        await page.waitForTimeout(400);
        const len = await page.locator('#out').evaluate(e => e.innerText.trim().length).catch(() => 0);
        if (len < 50) watch.add('結果が出ない', `例題「${label}」を押しても結果欄がほとんど空です（${len} 文字）`);
      }
      await explore(page, watch, { name: '詳しい画面', skip: SKIP, maxClicks: 60, stateKey: viewOf,
        restore: async pg => { await freshGoto(pg, `${p.path}#detail`); } });
    });

    if (p.views.includes('doc')) {
      test(`${p.name}：試験設計書の画面`, async ({ page, watch }) => {
        await openView(page, p, 'doc');
        await explore(page, watch, { name: '試験設計書', skip: SKIP, maxClicks: 30, stateKey: viewOf,
          restore: async pg => { await freshGoto(pg, `${p.path}#doc`); } });
      });
    }
  });
}
