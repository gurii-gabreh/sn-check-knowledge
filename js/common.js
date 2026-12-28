// 共通: ヘッダー・⚙設定(合言葉)・お知らせ・未保存のままページを離れるときの確認・文字の無害化
var Common = (function () {
  var dirty = false;
  // マネージャーアプリは公開時にdashboard.htmlがindex.htmlとして置かれる(progress-tracker-dashboardのdeploy-pages.yml)ため、
  // ファイル名は付けずにフォルダのURL+#knowledgeにする(12/28、dashboard.html指定で404になった反省)。
  var KNOWLEDGE_HUB_URL = 'https://gurii-gabreh.github.io/progress-tracker-dashboard/#knowledge';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function renderHeader(active, extraHtml) {
    // 2026-12-28変更(PTD-177、ユーザー指示「ナレッジを押したら、マネージャアプリにあるナレッジに推移してほしい」):
    // 上部の「ナレッジ」はマネージャーアプリのナレッジ一覧を新しいタブで開く。knowledge.html(検索・追加)は今のまま残し、
    // マネージャーのナレッジ一覧(Knowledge-Dashboard)に載せたリンクから開く。
    var links = [['index.html', 'チェックシート'], [KNOWLEDGE_HUB_URL, 'ナレッジ ↗', true], ['cautions.html', '⚠ 注意']];
    var nav = links.map(function (l) {
      return '<a href="' + l[0] + '"' + (l[2] ? ' target="_blank" rel="noopener"' : '') +
        (l[0] === active ? ' class="active"' : '') + '>' + l[1] + '</a>';
    }).join('');
    var h = document.createElement('header');
    h.className = 'site';
    h.innerHTML = '<span class="brand">Check Sheet &amp; Knowledge</span><nav>' + nav +
      '</nav><button type="button" id="open-settings" aria-label="設定">⚙ 設定</button>' + (extraHtml || '');
    document.body.insertBefore(h, document.body.firstChild);

    var bg = document.createElement('div');
    bg.className = 'modal-bg'; bg.id = 'settings-modal';
    bg.innerHTML = '<div class="modal" role="dialog" aria-label="設定"><h2 style="font-size:17px;margin-top:0">⚙ 設定</h2>' +
      '<p class="muted">合言葉はこのブラウザだけに保存されます(リポジトリには置きません)。保存するときに使います。</p>' +
      '<label>合言葉<br><input type="password" id="set-pass" autocomplete="off" style="width:100%"></label>' +
      '<div class="row" style="margin-top:12px;justify-content:flex-end">' +
      '<button class="btn" type="button" id="clear-pass">消す</button>' +
      '<button class="btn" type="button" id="close-settings">閉じる</button>' +
      '<button class="btn primary" type="button" id="save-pass">保存</button></div></div>';
    document.body.appendChild(bg);
    var t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t);

    document.getElementById('open-settings').onclick = function () {
      document.getElementById('set-pass').value = Api.getPassphrase();
      bg.classList.add('open');
    };
    document.getElementById('close-settings').onclick = function () { bg.classList.remove('open'); };
    document.getElementById('save-pass').onclick = function () {
      Api.setPassphrase(document.getElementById('set-pass').value.trim());
      bg.classList.remove('open'); toast('合言葉を保存しました');
    };
    document.getElementById('clear-pass').onclick = function () {
      Api.setPassphrase(''); document.getElementById('set-pass').value = ''; toast('合言葉を消しました');
    };
  }

  function toast(msg) {
    var t = document.getElementById('toast'); if (!t) return;
    t.textContent = msg; t.style.display = 'block';
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.style.display = 'none'; }, 2500);
  }

  function setDirty(v) { dirty = v; }
  window.addEventListener('beforeunload', function (e) {
    if (dirty) { e.preventDefault(); e.returnValue = ''; }
  });

  function showError(el, msg) {
    el.innerHTML = '<div class="notice ng">' + esc(msg) + ' <a href="javascript:location.reload()">再読み込み</a></div>';
  }

  // 本文の表示: ```で囲まれた部分はコードとして等幅で出す(それ以外は文字のまま)
  function bodyHtml(body) {
    return String(body || '').split(/```[a-zA-Z]*\n?/).map(function (part, i) {
      return i % 2 ? '<pre><code>' + esc(part) + '</code></pre>' : esc(part);
    }).join('');
  }

  function openSettings() { document.getElementById('open-settings').click(); }

  // 小さな画面(モーダル)を開く。idで閉じるボタンなどを指定できる
  function modal(id, title, innerHtml, closeId) {
    var bg = document.getElementById(id);
    if (!bg) { bg = document.createElement('div'); bg.className = 'modal-bg'; bg.id = id; document.body.appendChild(bg); }
    bg.innerHTML = '<div class="modal" role="dialog" aria-label="' + esc(title) + '"><h2 style="font-size:17px;margin-top:0">' + esc(title) + '</h2>' +
      innerHtml + '<div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn" type="button" id="' + closeId + '">閉じる</button></div></div>';
    bg.classList.add('open');
    document.getElementById(closeId).onclick = function () { bg.classList.remove('open'); };
    bg.onclick = function (e) { if (e.target === bg) bg.classList.remove('open'); };
    return bg;
  }

  // 関連ナレッジを呼び出して見せる(新しいデータは作らず、knowledge.jsonから番号で探して表示)
  var knCache = null;
  function knowledgeItems() {
    if (knCache) return Promise.resolve(knCache);
    return Api.loadJson('data/knowledge.json').then(function (d) { knCache = (d && d.items) || []; return knCache; });
  }
  function showRelatedKnowledge(ids, title) {
    return knowledgeItems().then(function (items) {
      var hits = items.filter(function (i) { return ids.indexOf(i.id) >= 0; });
      var html = hits.map(function (i) {
        return '<details class="card"><summary><span class="muted">' + esc(i.id) + '</span> ' + esc(i.title) + '</summary>' +
          '<div class="kn-body">' + bodyHtml(i.body) + '</div></details>';
      }).join('') || '<div class="muted">関連ナレッジはありません</div>';
      modal('rel-modal', '📘 関連ナレッジ' + (title ? '(' + title + ')' : ''), html, 'rel-close');
    });
  }

  // チェックシートの一覧(製品→種類)を読む。種類のID(例 servicenow/impl)から名前を引けるようにする
  function loadSheets() {
    return Api.loadJson('data/checksheets.json').then(function (d) {
      var products = (d && d.products) || [], byId = {};
      products.forEach(function (p) { p.sheets.forEach(function (s) { byId[s.id] = { product: p, sheet: s }; }); });
      return { products: products, byId: byId };
    });
  }

  return { loadSheets: loadSheets, esc: esc, renderHeader: renderHeader, toast: toast, setDirty: setDirty, showError: showError,
    openSettings: openSettings, modal: modal, bodyHtml: bodyHtml, showRelatedKnowledge: showRelatedKnowledge };
})();
