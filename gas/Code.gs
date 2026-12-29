/**
 * SN Check & Knowledge 保存用GAS(倉庫番)
 *
 * 置き方: Google Apps Script の新しいプロジェクトにこのファイルの中身を貼り付け、
 *        「デプロイ → 新しいデプロイ → 種類: ウェブアプリ / 実行ユーザー: 自分 / アクセス: 全員」で公開する。
 * スクリプトプロパティ(プロジェクトの設定 → スクリプト プロパティ)に次の2つを登録する。値はリポジトリに書かない。
 *   GITHUB_TOKEN : sn-check-knowledge だけに Contents の読み書き権限を付けた GitHub の鍵
 *   PASSPHRASE   : 保存するときの合言葉
 * コードを変えたら「デプロイを管理 → 編集 → バージョン: 新バージョン」で再デプロイが必要。
 *
 * 教訓の反映: GASで日本語が化けないよう、受け取り・GitHubからの読み込み・書き込みの3か所でUTF-8を明示する(CL-053)。
 */
var REPO = 'gurii-gabreh/sn-check-knowledge';
var BRANCH = 'main';
var TZ = 'Asia/Tokyo';

function doGet() {
  return json_({ ok: true, message: 'SN Check & Knowledge GAS is running' });
}

function doPost(e) {
  try {
    // ① 受け取り: UTF-8 を明示して読む(CL-053)
    var req = JSON.parse(Utilities.newBlob(e.postData.getBytes()).getDataAsString('UTF-8'));
    var payload = req.payload || {};

    // 読み取りは合言葉不要(公開リポジトリの内容を最新で返すだけ)
    if (req.action === 'getCase') return json_(getCase_(payload));

    var props = PropertiesService.getScriptProperties();
    var pass = props.getProperty('PASSPHRASE');
    if (!pass || req.passphrase !== pass) return json_({ ok: false, error: 'passphrase' });

    // 同時に保存されたときに1件ずつ処理する
    var lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      if (req.action === 'createCase') return json_(createCase_(payload));
      if (req.action === 'saveCase') return json_(saveCase_(payload));
      if (req.action === 'addKnowledge') return json_(addKnowledge_(payload));
      return json_({ ok: false, error: 'invalid' });
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    if (err && err.code) return json_({ ok: false, error: err.code });
    console.error(err);
    return json_({ ok: false, error: 'server' });   // 鍵などの情報は返さない
  }
}

// ---- 処理 ----

function getCase_(p) {
  var path = casePath_(p.caseId);
  var f = ghGet_(path);
  if (!f) return { ok: false, error: 'notfound' };
  return { ok: true, case: f.json, sha: f.sha };
}

function createCase_(p) {
  var name = String(p.name || '').trim();
  if (!name || name.length > 100) throw fail_('invalid');
  // 2026-12-29(PTD-178): チェックシートの種類ごとに雛形を選ぶ。種類は data/checksheets.json の一覧にあるものだけ受け付ける
  var sheetId = p.sheet == null || p.sheet === '' ? DEFAULT_SHEET : String(p.sheet);
  if (!/^[a-z0-9-]+\/[a-z0-9-]+$/.test(sheetId)) throw fail_('invalid');
  var tplPath = templatePathOf_(sheetId);
  var tpl = ghGet_(tplPath);
  if (!tpl) throw fail_('invalid');
  var idx = ghGet_('data/cases/index.json') || { json: { cases: [] }, sha: null };
  var day = Utilities.formatDate(new Date(), TZ, 'yyyyMMdd');
  var n = 1;
  idx.json.cases.forEach(function (c) {
    var m = String(c.id).match(/^C-(\d{8})-(\d+)$/);
    if (m && m[1] === day) n = Math.max(n, Number(m[2]) + 1);
  });
  var id = 'C-' + day + '-' + (n < 10 ? '0' + n : String(n));
  var now = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  var sections = tpl.json.sections.map(function (s) {
    return { key: s.key, title: s.title, items: s.items.map(function (i) {
      return { id: i.id, text: i.text, keywords: i.keywords || [], checked: false };
    }) };
  });
  var c = { id: id, name: name, sheet: sheetId, createdAt: now, sections: sections, history: [] };
  ghPut_(casePath_(id), c, null, '案件を作成: ' + id);
  var pr = progress_(sections);
  idx.json.cases.unshift({ id: id, name: name, sheet: sheetId, createdAt: now, lastSavedAt: '', checked: pr.checked, total: pr.total });
  idx.json.updatedAt = now;
  ghPut_('data/cases/index.json', idx.json, idx.sha, '案件一覧に追加: ' + id);
  return { ok: true, caseId: id, sheet: sheetId };
}

var DEFAULT_SHEET = 'servicenow/impl'; // 種類の指定がない案件(12/28以前に作った案件を含む)は実装チェックシート

/** data/checksheets.json から種類IDに対応する雛形のパスを探す。見つからない・不正なパスなら invalid */
function templatePathOf_(sheetId) {
  var list = ghGet_('data/checksheets.json');
  var found = null;
  ((list && list.json.products) || []).forEach(function (pr) {
    (pr.sheets || []).forEach(function (s) { if (s.id === sheetId) found = s.template; });
  });
  if (!found || !/^data\/[a-z0-9-]+\.json$/.test(found)) throw fail_('invalid');
  return found;
}

function saveCase_(p) {
  var path = casePath_(p.caseId);
  var f = ghGet_(path);
  if (!f) throw fail_('notfound');
  if (p.sha !== f.sha) throw fail_('conflict');   // 開いたときから他の端末で保存されている
  var checks = p.checks || {};
  var changed = 0;
  f.json.sections.forEach(function (s) {
    s.items.forEach(function (i) {
      if (Object.prototype.hasOwnProperty.call(checks, i.id)) {
        var v = checks[i.id] === true;
        if (i.checked !== v) { i.checked = v; changed++; }
      }
    });
  });
  var savedAt = Utilities.formatDate(new Date(), TZ, 'yyyy/MM/dd HH:mm');
  f.json.history = f.json.history || [];
  f.json.history.unshift({ savedAt: savedAt, changed: changed });
  var newSha = ghPut_(path, f.json, f.sha, 'チェックを保存: ' + f.json.id + '(' + changed + '件変更)');

  var idx = ghGet_('data/cases/index.json');
  if (idx) {
    var pr = progress_(f.json.sections);
    idx.json.cases.forEach(function (c) {
      if (c.id === f.json.id) { c.lastSavedAt = savedAt; c.checked = pr.checked; c.total = pr.total; }
    });
    ghPut_('data/cases/index.json', idx.json, idx.sha, '案件一覧を更新: ' + f.json.id);
  }
  return { ok: true, savedAt: savedAt, case: f.json, sha: newSha };
}

function addKnowledge_(p) {
  var title = String(p.title || '').trim();
  var body = String(p.body || '').trim();
  if (!title || !body || title.length > 200) throw fail_('invalid');
  var f = ghGet_('data/knowledge.json');
  if (!f) throw fail_('notfound');
  var max = 0;
  f.json.items.forEach(function (i) { var m = String(i.id).match(/^KN-(\d+)$/); if (m) max = Math.max(max, Number(m[1])); });
  var id = 'KN-' + ('00' + (max + 1)).slice(-3);
  var tags = String(p.tags || '').split(/[,、]/).map(function (t) { return t.trim(); }).filter(String);
  f.json.items.push({
    id: id, title: title, category: String(p.category || '未分類').trim() || '未分類', body: body, tags: tags,
    sourceCase: String(p.sourceCase || '').trim() || 'なし',
    date: Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'),
    infoAsOf: Utilities.formatDate(new Date(), TZ, 'yyyy-MM'),
    officialCheck: '未(画面から手入力)', keywords: []
  });
  f.json.updatedAt = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  ghPut_('data/knowledge.json', f.json, f.sha, 'ナレッジを追加: ' + id + '(画面から)');
  return { ok: true, id: id };
}

// ---- 共通 ----

function casePath_(id) {
  if (!/^C-\d{8}-\d{2,}$/.test(String(id || ''))) throw fail_('invalid');   // ファイルの場所を勝手に指定されないようにする
  return 'data/cases/' + id + '.json';
}

function progress_(sections) {
  var t = 0, c = 0;
  sections.forEach(function (s) { s.items.forEach(function (i) { t++; if (i.checked) c++; }); });
  return { checked: c, total: t };
}

function fail_(code) { var e = new Error(code); e.code = code; return e; }

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function api_(path) {
  return 'https://api.github.com/repos/' + REPO + '/contents/' + path.split('/').map(encodeURIComponent).join('/');
}

function headers_() {
  return {
    Authorization: 'Bearer ' + PropertiesService.getScriptProperties().getProperty('GITHUB_TOKEN'),
    Accept: 'application/vnd.github+json'
  };
}

// GitHubから読む: 無ければ null。② UTF-8 を明示して中身を戻す(CL-053)
function ghGet_(path) {
  var res = UrlFetchApp.fetch(api_(path) + '?ref=' + BRANCH, { method: 'get', headers: headers_(), muteHttpExceptions: true });
  var code = res.getResponseCode();
  if (code === 404) return null;
  if (code !== 200) throw fail_('server');
  var data = JSON.parse(res.getContentText());
  var text = Utilities.newBlob(Utilities.base64Decode(String(data.content).replace(/\n/g, ''))).getDataAsString('UTF-8');
  return { json: JSON.parse(text), sha: data.sha };
}

// GitHubへ書く: 版(sha)が違えば conflict。③ UTF-8 を明示して書く(CL-053)
function ghPut_(path, obj, sha, message) {
  var body = {
    message: message,
    content: Utilities.base64Encode(JSON.stringify(obj, null, 2) + '\n', Utilities.Charset.UTF_8),
    branch: BRANCH
  };
  if (sha) body.sha = sha;
  var res = UrlFetchApp.fetch(api_(path), {
    method: 'put', headers: headers_(), contentType: 'application/json',
    payload: JSON.stringify(body), muteHttpExceptions: true
  });
  var code = res.getResponseCode();
  if (code === 409 || code === 422) throw fail_('conflict');
  if (code !== 200 && code !== 201) throw fail_('server');
  return JSON.parse(res.getContentText()).content.sha;
}
