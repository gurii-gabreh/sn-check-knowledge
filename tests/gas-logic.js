// gas/Code.gs のロジック確認(GASの仕組みを偽物に置き換えて、Node上で動かす)
// 使い方: リポジトリ直下で `node tests/gas-logic.js`
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const store = {}; // path -> {text, sha}  偽のGitHub
function sha(text) { return crypto.createHash('sha1').update(text).digest('hex'); }
function seed(p, obj) { const t = JSON.stringify(obj, null, 2); store[p] = { text: t, sha: sha(t) }; }
seed('data/template.json', JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data/template.json'), 'utf8')));
const TPL_COUNT = JSON.parse(store['data/template.json'].text).sections.reduce((n, s) => n + s.items.length, 0);
seed('data/cases/index.json', { cases: [] });
// 2026-12-29追加(PTD-178): チェックシートの種類(checksheets.json)と2つ目の雛形
seed('data/checksheets.json', JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data/checksheets.json'), 'utf8')));
const DOC_TPL_PATH = 'data/template-doc-review.json';
const DOC_TPL_FILE = path.join(__dirname, '..', DOC_TPL_PATH);
if (fs.existsSync(DOC_TPL_FILE)) seed(DOC_TPL_PATH, JSON.parse(fs.readFileSync(DOC_TPL_FILE, 'utf8')));
const DOC_COUNT = store[DOC_TPL_PATH] ? JSON.parse(store[DOC_TPL_PATH].text).sections.reduce((n, s) => n + s.items.length, 0) : -1;
seed('data/knowledge.json', { items: [{ id: 'KN-019', title: 'x', category: 'c', body: 'b', tags: [] }] });

function blob(bytes) {
  return {
    getBytes: () => bytes,
    getDataAsString: (cs) => Buffer.from(bytes).toString(cs && cs.toUpperCase() === 'UTF-8' ? 'utf8' : 'latin1')
  };
}
const ctx = {
  console,
  JSON,
  Utilities: {
    Charset: { UTF_8: 'UTF-8' },
    newBlob: (x) => blob(Array.isArray(x) ? Buffer.from(x) : Buffer.from(String(x), 'latin1')),
    base64Encode: (s, cs) => { if (cs !== 'UTF-8') throw new Error('base64Encode に UTF-8 の指定がない'); return Buffer.from(s, 'utf8').toString('base64'); },
    base64Decode: (s) => Array.from(Buffer.from(s, 'base64')),
    formatDate: (d, tz, f) => f === 'yyyyMMdd' ? '20261220' : f === 'yyyy-MM' ? '2026-12' : f === 'yyyy-MM-dd' ? '2026-12-20' : '2026/12/20 10:00',
    sleep: () => {}
  },
  PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => ({ PASSPHRASE: 'あいことば', GITHUB_TOKEN: 'dummy' })[k] }) },
  LockService: { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) },
  ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (s) => ({ setMimeType: () => ({ body: s }) }) },
  UrlFetchApp: {
    fetch: (url, opt) => {
      const p = decodeURIComponent(url.split('/contents/')[1].split('?')[0]);
      const method = (opt.method || 'get').toLowerCase();
      if (method === 'get') {
        const f = store[p];
        if (!f) return { getResponseCode: () => 404, getContentText: () => '{}' };
        return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ sha: f.sha, content: Buffer.from(f.text, 'utf8').toString('base64') }) };
      }
      const body = JSON.parse(opt.payload);
      const cur = store[p];
      if ((cur && body.sha !== cur.sha) || (!cur && body.sha)) return { getResponseCode: () => 409, getContentText: () => '{}' };
      const text = Buffer.from(body.content, 'base64').toString('utf8');
      store[p] = { text, sha: sha(text) };
      return { getResponseCode: () => cur ? 200 : 201, getContentText: () => JSON.stringify({ content: { sha: store[p].sha } }) };
    }
  }
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'gas/Code.gs'), 'utf8'), ctx);

function post(obj) {
  const bytes = Array.from(Buffer.from(JSON.stringify(obj), 'utf8'));
  const out = ctx.doPost({ postData: { getBytes: () => bytes, contents: Buffer.from(bytes).toString('latin1') } });
  return JSON.parse(out.body);
}
const read = (p) => JSON.parse(store[p].text);
const results = [];
const check = (n, ok, d) => results.push({ n, ok, d });

const P = 'あいことば';
let r = post({ action: 'createCase', passphrase: 'ちがう', payload: { name: 'テスト' } });
check('合言葉違いは拒否', r.ok === false && r.error === 'passphrase', JSON.stringify(r));

r = post({ action: 'createCase', passphrase: P, payload: { name: 'インシデント自動割当の改修 🚀' } });
check('案件を作成できる', r.ok === true && r.caseId === 'C-20261220-01', JSON.stringify(r));
const cid = r.caseId;
check('案件ファイルに雛形が写る(雛形と同じ項目数・全て未チェック)', store['data/cases/' + cid + '.json'] && (() => { const c = read('data/cases/' + cid + '.json'); const its = c.sections.flatMap(s => s.items); return its.length === TPL_COUNT && its.every(i => i.checked === false); })());
check('日本語・絵文字が化けない', store['data/cases/' + cid + '.json'] && read('data/cases/' + cid + '.json').name === 'インシデント自動割当の改修 🚀');
check('案件一覧に追加される', read('data/cases/index.json').cases.length === 1 && read('data/cases/index.json').cases[0].total === TPL_COUNT);

r = post({ action: 'createCase', passphrase: P, payload: { name: '2件目' } });
check('種類の指定なしは実装チェックシート扱い(既存互換)', read('data/cases/' + cid + '.json').sheet === 'servicenow/impl' && read('data/cases/index.json').cases.every(c => c.sheet === 'servicenow/impl'));
check('同じ日の2件目は連番', r.caseId === 'C-20261220-02', r.caseId);

// 2026-12-29追加(PTD-178): 種類を指定した案件作成
r = post({ action: 'createCase', passphrase: P, payload: { name: '設計書レビュー', sheet: 'servicenow/doc-review' } });
check('設計書レビューの案件を作成できる(作った種類を返す)', r.ok === true && r.sheet === 'servicenow/doc-review', JSON.stringify(r));
check('設計書レビューの雛形(60項目)で作られる', r.ok === true && (() => { const c = read('data/cases/' + r.caseId + '.json'); return c.sheet === 'servicenow/doc-review' && DOC_COUNT === 60 && c.sections.flatMap(x => x.items).length === 60; })());
check('一覧にも種類が記録される', r.ok === true && read('data/cases/index.json').cases[0].sheet === 'servicenow/doc-review' && read('data/cases/index.json').cases[0].total === 60);
r = post({ action: 'createCase', passphrase: P, payload: { name: 'x', sheet: 'servicenow/nothing' } });
check('一覧にない種類は拒否', r.ok === false && r.error === 'invalid', JSON.stringify(r));
r = post({ action: 'createCase', passphrase: P, payload: { name: 'x', sheet: '../../etc' } });
check('不正な形式の種類は拒否', r.ok === false && r.error === 'invalid', JSON.stringify(r));
r = post({ action: 'getCase', payload: { caseId: cid } });
check('合言葉なしで最新を読める(getCase)', r.ok === true && r.case && typeof r.sha === 'string', JSON.stringify(r).slice(0, 80));
const sha1 = r.sha;

r = post({ action: 'saveCase', passphrase: P, payload: { caseId: cid, sha: sha1, checks: { 'PRJ-001': true, 'REQ-002': true } } });
check('チェックを保存できる', r.ok === true && r.case.history.length === 1 && r.case.history[0].changed === 2, JSON.stringify(r).slice(0, 120));
check('一覧の進み具合が更新される', read('data/cases/index.json').cases.find(c => c.id === cid).checked === 2);

r = post({ action: 'saveCase', passphrase: P, payload: { caseId: cid, sha: sha1, checks: { 'PRJ-001': false } } });
check('古い版からの保存は競合で止まる', r.ok === false && r.error === 'conflict', JSON.stringify(r));

r = post({ action: 'saveCase', passphrase: P, payload: { caseId: '../../template', sha: 'x', checks: {} } });
check('不正な案件IDは拒否', r.ok === false && r.error === 'invalid', JSON.stringify(r));

r = post({ action: 'addKnowledge', passphrase: P, payload: { title: '承認の注意 ✅', category: 'ワークフロー・承認', body: '本文です\n2行目', tags: 'A, B', sourceCase: '' } });
check('ナレッジを追加でき番号が自動', r.ok === true && r.id === 'KN-020', JSON.stringify(r));
check('追加したナレッジの中身', (() => { const k = read('data/knowledge.json').items.find(i => i.id === 'KN-020'); return k && k.title === '承認の注意 ✅' && k.tags.join('|') === 'A|B'; })());

r = post({ action: 'addKnowledge', passphrase: P, payload: { title: '', body: '' } });
check('タイトル・本文が空のナレッジは拒否', r.ok === false && r.error === 'invalid', JSON.stringify(r));

let ng = 0;
for (const x of results) { if (!x.ok) ng++; console.log((x.ok ? 'OK ' : 'NG ') + x.n + (x.ok || x.d === undefined ? '' : ' (' + x.d + ')')); }
console.log(`--- ${results.length - ng}/${results.length} OK`);
process.exit(ng ? 1 : 0);
