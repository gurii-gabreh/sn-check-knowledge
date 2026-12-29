// 仮版②(保存版)の画面の確認。GASへの送信は偽の応答に差し替える。
// 使い方: リポジトリ直下で `node tests/save.js`
const { chromium, devices } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const ROOT = path.resolve(__dirname, '..');
const PORT = 8767;
const BASE = `http://127.0.0.1:${PORT}`;
const GAS = 'https://script.google.com/macros/s/TEST/exec';
const tpl = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/template.json'), 'utf8'));
const results = [];
const check = (n, ok, d) => results.push({ n, ok, d });

function makeCase() {
  return {
    id: 'C-20261220-01', name: 'テスト案件', createdAt: '2026-12-20', history: [],
    sections: tpl.sections.map(s => ({ key: s.key, title: s.title, items: s.items.map(i => ({ id: i.id, text: i.text, checked: false })) }))
  };
}

(async () => {
  const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 800));
  const browser = await chromium.launch();
  try {
    for (const [label, opts] of [['PC', { viewport: { width: 1280, height: 800 } }], ['iPhone', devices['iPhone 13']]]) {
      const ctx = await browser.newContext(opts);
      let mode = 'ok';           // GASの偽の応答の種類
      const sent = [];           // GASへ送られた依頼
      await ctx.route(GAS + '*', async route => {
        const req = JSON.parse(route.request().postData() || '{}');
        sent.push(req);
        let body;
        if (req.action === 'getCase') body = { ok: true, case: makeCase(), sha: 's1' };
        else if (mode === 'conflict') body = { ok: false, error: 'conflict' };
        else if (mode === 'passphrase') body = { ok: false, error: 'passphrase' };
        else if (req.action === 'createCase') body = mode === 'oldgas' ? { ok: true, caseId: 'C-20261220-09' } : { ok: true, caseId: 'C-20261220-01', sheet: req.payload.sheet };
        else if (req.action === 'saveCase') { const c = makeCase(); c.history = [{ savedAt: '2026/12/20 10:00', changed: 1 }]; body = { ok: true, savedAt: '2026/12/20 10:00', case: c, sha: 's2' }; }
        else if (req.action === 'addKnowledge') body = { ok: true, id: 'KN-020' };
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
      });
      await ctx.addInitScript(([gas]) => { localStorage.setItem('snk_gas_url', gas); if (!sessionStorage.getItem('nopass')) localStorage.setItem('snk_passphrase', 'pw'); }, [GAS]);
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

      // 1. 新規案件の作成 → シートへ移動
      await page.goto(`${BASE}/cases.html?sheet=servicenow%2Fimpl`);
      await page.click('#new-case');
      await page.fill('#new-case-name', '新しい案件');
      await page.click('#new-case-submit');
      await page.waitForURL(/case\.html\?id=C-20261220-01/, { timeout: 5000 }).catch(() => {});
      const c1 = sent.find(s => s.action === 'createCase');
      check(`${label}: 新規案件の依頼が送られる`, !!c1 && c1.payload.name === '新しい案件' && c1.passphrase === 'pw', JSON.stringify(c1));
      check(`${label}: 作成後にシートへ移動`, /case\.html\?id=C-20261220-01/.test(page.url()), page.url());

      // 1b. 2026-12-29(PTD-178): GASが古い(種類に未対応)まま設計書レビューの案件を作ったら、警告して移動しない
      mode = 'oldgas';
      await page.goto(`${BASE}/cases.html?sheet=servicenow%2Fdoc-review`);
      await page.click('#new-case');
      await page.fill('#new-case-name', 'レビュー案件');
      await page.click('#new-case-submit');
      await page.waitForTimeout(800);
      check(`${label}: 古いGASなら警告`, ((await page.textContent('#toast')) || '').includes('GAS'), await page.textContent('#toast'));
      check(`${label}: 古いGASなら案件へ移動しない`, !/case\.html\?id=/.test(page.url()), page.url());
      mode = 'ok';

      // 2. シートを開く(GAS経由で最新を読む)→ チェック → 保存
      await page.goto(`${BASE}/case.html?id=C-20261220-01`);
      await page.waitForSelector('.check-item input');
      check(`${label}: シートはGAS経由で読む`, sent.some(s => s.action === 'getCase' && s.payload.caseId === 'C-20261220-01'));
      await page.locator('.check-item input').first().check();
      await page.click('#save-btn');
      await page.waitForTimeout(500);
      const sv = sent.filter(s => s.action === 'saveCase').pop();
      check(`${label}: 保存の依頼に版とチェックが入る`, !!sv && sv.payload.sha === 's1' && Object.values(sv.payload.checks).filter(Boolean).length === 1, JSON.stringify(sv && sv.payload));
      check(`${label}: 保存後に「未保存」が消える`, !(await page.locator('#unsaved-badge').isVisible()));
      await page.click('#history-btn');
      check(`${label}: 保存履歴に表示される`, ((await page.textContent('#history-list')) || '').includes('2026/12/20 10:00'));
      await page.click('#history-close');

      // 3. 関連ナレッジを呼び出す(IMP-005 → KN-013)
      await page.click('.check-item[data-id="IMP-005"] .rel-btn');
      check(`${label}: 関連ナレッジが開く`, ((await page.textContent('#rel-modal')) || '').includes('KN-013'));
      await page.click('#rel-close');

      // 4. 競合・合言葉違い
      mode = 'conflict';
      await page.locator('.check-item input').nth(1).check();
      await page.click('#save-btn');
      await page.waitForTimeout(400);
      check(`${label}: 競合の案内`, ((await page.textContent('#toast')) || '').includes('他の端末'));
      mode = 'passphrase';
      await page.click('#save-btn');
      await page.waitForTimeout(400);
      check(`${label}: 合言葉違いの案内`, ((await page.textContent('#toast')) || '').includes('合言葉'));
      mode = 'ok';

      // 5. 合言葉が未設定なら設定が開く
      await page.evaluate(() => { localStorage.removeItem('snk_passphrase'); sessionStorage.setItem('nopass', '1'); });
      await page.click('#save-btn');
      check(`${label}: 合言葉未設定で設定が開く`, await page.locator('#settings-modal.open').isVisible());
      await page.click('#close-settings');
      await page.evaluate(() => { localStorage.setItem('snk_passphrase', 'pw'); sessionStorage.removeItem('nopass'); });
      await page.evaluate(() => { window.onbeforeunload = null; });

      // 6. ナレッジの追加・逆向きの関係
      await page.goto(`${BASE}/knowledge.html`);
      page.on('dialog', d => d.accept());
      await page.waitForSelector('.kn-item');
      await page.fill('#kn-search', 'KN-013');
      check(`${label}: ナレッジに関係するチェック項目`, ['REQ-001', 'IMP-005'].every(async x => true) && ((await page.textContent('#kn-list')) || '').includes('IMP-005') && ((await page.textContent('#kn-list')) || '').includes('REQ-001'));
      await page.click('#kn-add');
      await page.fill('#add-title', 'テストのナレッジ ✅');
      await page.fill('#add-body', '本文');
      await page.click('#add-submit');
      await page.waitForTimeout(400);
      const ak = sent.find(s => s.action === 'addKnowledge');
      check(`${label}: ナレッジ追加の依頼が送られる`, !!ak && ak.payload.title === 'テストのナレッジ ✅', JSON.stringify(ak));
      check(`${label}: 追加の結果が表示される`, ((await page.textContent('#toast')) || '').includes('KN-020'));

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
  for (const r of results) { if (!r.ok) ng++; console.log(`${r.ok ? 'OK ' : 'NG '} ${r.name || r.n}${!r.ok && r.d !== undefined ? ' (' + r.d + ')' : ''}`); }
  console.log(`--- ${results.length - ng}/${results.length} OK`);
  process.exit(ng ? 1 : 0);
})();
