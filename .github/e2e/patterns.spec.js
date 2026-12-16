// いろいろな画面の幅・入力・再読み込みで動かして、表示崩れや不具合の疑いを探す（試験設計ナビ）
// ここで見つけたことはテストの失敗にはせず、「見つかった点」として結果に載せる
const { test, expect, freshGoto, explore, checkLayout, shot, tryInputs, corruptStorage, note, VIEWPORTS } = require('./harness');
test.use({ soft: true });

const PAGES = [{ name: '一般版', path: '/' }, { name: '生物工学版', path: '/bio/' }];
const SKIP = ['#goHome', '#backEntry', '#backGuide', '#docBack', '#clearAll', '#reset', '[data-file="open"]', '#designFileIn'];
const viewOf = page => page.evaluate(() => (document.body.className.match(/\bv-[a-z]+/) || ['?'])[0]);

async function accept(page) {
  const chk = page.locator('#tosChk');
  if (await chk.isVisible({ timeout: 15000 }).catch(() => false)) { await chk.check(); await page.locator('#tosGo').click(); }
}
async function openView(page, path, view) {
  await freshGoto(page, path);
  await accept(page);
  if (view) await freshGoto(page, `${path}#${view}`);
  await page.waitForTimeout(400);
}

for (const vp of VIEWPORTS) {
  test.describe(`画面の幅：${vp.name}`, () => {
    test.use(vp.use);
    for (const p of PAGES) {
      test(`表示の確認：${p.name}・${vp.name}`, async ({ page, watch }) => {
        const L = s => `${p.name}・${s}・${vp.name}`;
        await freshGoto(page, p.path);
        await checkLayout(page, L('了承の画面'), { mobile: vp.mobile }); await shot(page, L('了承'));
        await accept(page);
        await checkLayout(page, L('最初の画面'), { mobile: vp.mobile }); await shot(page, L('最初'));
        await openView(page, p.path, 'guide');
        await checkLayout(page, L('かんたんガイド'), { mobile: vp.mobile }); await shot(page, L('ガイド'));
        await openView(page, p.path, 'detail');
        const fold = page.locator('#presets .pfold');
        if (await fold.isVisible().catch(() => false)) {   // スマホでは例題が折りたたまれている。開いてから選ぶ
          watch.st.action = '例題の折りたたみを開いた'; await fold.click(); await page.waitForTimeout(200);
          const all = await page.locator('#presets button[data-k]').count();
          const vis = await page.locator('#presets button[data-k]:visible').count();
          if (vis < all) note('bug', '例題が開かない', `例題の折りたたみを開いても、${all} 個中 ${vis} 個しか見えません`, L('詳しい画面'));
        }
        const b = page.locator('#presets button[data-k]').first();
        if (await b.count()) { watch.st.action = '最初の例題を押した'; await b.click(); await page.waitForTimeout(500); }
        await checkLayout(page, L('詳しい画面（例題）'), { mobile: vp.mobile }); await shot(page, L('詳しい'));
        if (p.path === '/bio/') {
          await openView(page, p.path, 'doc');
          await checkLayout(page, L('試験設計書'), { mobile: vp.mobile }); await shot(page, L('設計書'));
        }
      });
    }
  });
}

for (const p of PAGES) {
  test(`入力の境界値：${p.name}`, async ({ page, watch }) => {
    await openView(page, p.path, 'detail');
    const presets = page.locator('#presets button[data-k]');
    const n = await presets.count();
    for (let i = 0; i < n; i++) {
      await openView(page, p.path, 'detail');
      const b = presets.nth(i); const label = ((await b.textContent()) || '').trim().slice(0, 20);
      watch.st.action = `例題「${label}」を押した`;
      await b.click(); await page.waitForTimeout(300);
      await tryInputs(page, watch, { name: `${p.name}・詳しい画面（例題「${label}」）`, check: '#out' });
      if (i >= 3) break;   // 時間がかかるので最初の4つまで
    }
    // ガイドの入力欄（作物名・処理の名前など）
    await openView(page, p.path, 'guide');
    for (let round = 0; round < 6; round++) {
      await tryInputs(page, watch, { name: `${p.name}・ガイド（${round + 1}画面目）` });
      const next = page.locator('#guide button:has-text("次へ"), #guide .gnext, #guide [data-g="next"]').first();
      if (!(await next.count()) || !(await next.isVisible().catch(() => false))) break;
      await next.click({ timeout: 1500 }).catch(() => {}); await page.waitForTimeout(300);
    }
  });

  test(`再読み込み・保存データ：${p.name}`, async ({ page, watch }) => {
    await openView(page, p.path, 'detail');
    await page.locator('#presets button[data-k]').nth(1).click().catch(() => {});
    await page.waitForTimeout(400);
    const before = await page.locator('#out').evaluate(e => e.innerText.trim().slice(0, 200)).catch(() => '');
    watch.st.action = '例題を選んだあと再読み込みした';
    await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(800);
    const after = await page.locator('#out').evaluate(e => e.innerText.trim().slice(0, 200)).catch(() => '');
    if (before && !after) note('bug', '再読み込みで結果が消える', '詳しい画面で例題を選んだあと再読み込みすると、結果欄が空になります', `${p.name}・詳しい画面`);
    // 端末に残したデータを壊して開き直す
    watch.st.action = '保存データを壊して開き直した';
    const k = await corruptStorage(page);
    await freshGoto(page, `${p.path}#detail`); await page.waitForTimeout(800);
    const t = await page.locator('body').evaluate(e => e.innerText.trim().length).catch(() => 0);
    if (t < 50) note('bug', '保存データが壊れると開けない', `端末に残したデータ（${k} 件）が壊れていると、画面がほとんど空になります`, `${p.name}`);
    // 戻る・進むボタン
    watch.st.action = 'ブラウザの「戻る」「進む」を押した';
    await openView(page, p.path, 'guide');
    await page.evaluate(() => { location.hash = '#detail'; }); await page.waitForTimeout(400);
    await page.goBack().catch(() => {}); await page.waitForTimeout(400);
    const v1 = await viewOf(page);
    if (v1 !== 'v-guide') note('ux', '「戻る」で前の画面に戻らない', `ガイド→詳しい画面と開いてから「戻る」を押すと、${v1} の画面になります`, `${p.name}`);
    await page.goForward().catch(() => {}); await page.waitForTimeout(400);
  });

  test(`すばやい連続操作：${p.name}`, async ({ page, watch }) => {
    await openView(page, p.path, 'detail');
    const presets = page.locator('#presets button[data-k]');
    const n = await presets.count();
    watch.st.action = '例題を間をあけずに次々押した';
    for (let r = 0; r < 3; r++) for (let i = 0; i < n; i++) await presets.nth(i).click({ timeout: 1500, noWaitAfter: true }).catch(() => {});
    await page.waitForTimeout(800);
    await checkLayout(page, `${p.name}・例題の連続切り替えのあと`);
    await explore(page, watch, { name: '連続操作のあと', skip: SKIP, maxClicks: 15, stateKey: viewOf, restore: async pg => { await freshGoto(pg, `${p.path}#detail`); } });
  });
}
