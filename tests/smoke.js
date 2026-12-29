// 仮版①(見るだけ版)の確認。使い方: リポジトリ直下で `node tests/smoke.js`
// 簡易サーバー(python3 -m http.server)を立てて、PC幅とiPhone幅で4画面を確かめる。
const { chromium, devices } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PORT = 8765;
const BASE = `http://127.0.0.1:${PORT}`;
const results = [];
function check(name, ok, detail) { results.push({ name, ok, detail }); }

(async () => {
  const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 800));
  const browser = await chromium.launch();
  try {
    for (const [label, opts] of [['PC', { viewport: { width: 1280, height: 800 } }], ['iPhone', devices['iPhone 13']]]) {
      const ctx = await browser.newContext(opts);
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

      const noHScroll = async () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

      // (0) トップ → ServiceNow → 実装チェックシート → 案件一覧(2段のボタン)
      await page.goto(`${BASE}/index.html`);
      await page.waitForSelector('.product-btn');
      const headerBg = await page.evaluate(() => getComputedStyle(document.querySelector('header.site')).backgroundColor);
      check(`${label}: ヘッダーの色が白以外`, headerBg !== 'rgb(255, 255, 255)' && headerBg !== 'rgba(0, 0, 0, 0)', headerBg);
      await page.click('.product-btn:has-text("ServiceNow")');
      await page.waitForSelector('.sheet-btn');
      check(`${label}: 「実装チェックシート」のボタン`, (await page.locator('.sheet-btn:has-text("実装チェックシート")').count()) === 1);
      check(`${label}: 「設計書レビューチェックシート」のボタン`, (await page.locator('.sheet-btn:has-text("設計書レビューチェックシート")').count()) === 1);
      await page.click('.sheet-btn:has-text("実装チェックシート")');
      // (1) 案件一覧
      await page.waitForSelector('#case-list .card');
      check(`${label}: 案件一覧が開く`, /cases\.html\?sheet=servicenow%2Fimpl|cases\.html\?sheet=servicenow\/impl/.test(page.url()), page.url());
      check(`${label}: 案件一覧の見出しに実装チェックシート`, ((await page.textContent('h1')) || '').includes('実装チェックシート'));
      check(`${label}: 案件一覧の横スクロールなし`, await noHScroll());

      // (2) ナレッジ
      await page.goto(`${BASE}/knowledge.html`);
      await page.waitForSelector('.kn-item');
      const total = await page.locator('.kn-item').count();
      check(`${label}: ナレッジ22件`, total === 22, total);
      await page.fill('#kn-search', 'MID アップグレード');
      const hit = await page.locator('.kn-item').allTextContents();
      check(`${label}: 「MID アップグレード」で絞り込み`, hit.length >= 1 && hit.every(t => /MID/i.test(t) && t.includes('アップグレード')) , hit.length);
      check(`${label}: ナレッジの横スクロールなし`, await noHScroll());

      // (3) 注意ページ
      await page.goto(`${BASE}/cautions.html`);
      await page.waitForSelector('.kw-btn');
      check(`${label}: キーワード8つ`, (await page.locator(".kw-btn").count()) === 8);
      await page.click('.kw-btn:has-text("翻訳")');
      const items = (await page.locator('#caution-items').textContent()) || '';
      const kns = (await page.locator('#caution-knowledge').textContent()) || '';
      check(`${label}: 「翻訳」のチェック項目`, ['REQ-001', 'IMP-005', 'IMP-006'].every(x => items.includes(x)));
      check(`${label}: 「翻訳」のナレッジ`, ['KN-009', 'KN-010', 'KN-013'].every(x => kns.includes(x)));
      check(`${label}: 注意ページの横スクロールなし`, await noHScroll());

      // (4) チェックシート(お試し表示)
      await page.goto(`${BASE}/case.html?preview=1`);
      await page.waitForSelector('.check-item input');
      const boxes = await page.locator('.check-item input').count();
      check(`${label}: 雛形の項目が全部出る`, boxes === 21, boxes);
      await page.locator('.check-item input').first().check();
      check(`${label}: チェックで「未保存」表示`, await page.locator('#unsaved-badge').isVisible());
      check(`${label}: 保存ボタンがヘッダーの中`, (await page.locator('header.site #save-btn').count()) === 1);
      check(`${label}: 保存ボタンが見える`, await page.locator('#save-btn').isVisible());
      check(`${label}: チェックシートの横スクロールなし`, await noHScroll());

      // (5) 設計書レビューチェックシート(お試し表示)  2026-12-29追加(PTD-178)
      await page.goto(`${BASE}/case.html?preview=1&sheet=servicenow%2Fdoc-review`);
      await page.waitForSelector('.check-item input');
      check(`${label}: 設計書レビューは60項目`, (await page.locator('.check-item input').count()) === 60);
      check(`${label}: 設計書レビューの見出し`, ((await page.textContent('#case-title')) || '').includes('設計書レビューチェックシート'));
      check(`${label}: 道しるべが設計書レビュー`, ((await page.textContent('.crumb')) || '').includes('設計書レビューチェックシート') && ((await page.getAttribute('.crumb a:last-child', 'href')) || '').includes('doc-review'));
      check(`${label}: 区分が4つ`, (await page.locator('details.section').count()) === 4);
      await page.click('.check-item[data-id="DOC-009"] .rel-btn');
      await page.waitForSelector('#rel-modal');
      const rel = (await page.textContent('#rel-modal')) || '';
      check(`${label}: DOC-009の📘で文章記載例のナレッジ3件`, ['KN-020', 'KN-021', 'KN-022'].every(x => rel.includes(x)), rel.slice(0, 80));
      check(`${label}: 設計書レビューの横スクロールなし`, await noHScroll());

      check(`${label}: コンソールエラーなし`, errors.length === 0, errors.join(' | '));
      await ctx.close();
    }
  } catch (e) {
    check('例外なく最後まで動く', false, e.message.split('\n')[0]);
  } finally {
    await browser.close();
    server.kill();
  }
  let ng = 0;
  for (const r of results) { if (!r.ok) ng++; console.log(`${r.ok ? 'OK ' : 'NG '} ${r.name}${r.detail !== undefined && !r.ok ? ' (' + r.detail + ')' : ''}`); }
  console.log(`--- ${results.length - ng}/${results.length} OK`);
  process.exit(ng ? 1 : 0);
})();
