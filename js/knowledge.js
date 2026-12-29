// ナレッジの係: 検索(空白で区切った全部の言葉を含むもの)・分類の絞り込み・本文の表示・関係するチェック項目・追加
var KnowledgeLogic = {
  terms: function (q) { return String(q || '').toLowerCase().split(/[\s\u3000]+/).filter(Boolean); },
  match: function (item, terms, category) {
    if (category && item.category !== category) return false;
    var hay = [item.id, item.title, item.body, (item.tags || []).join(' ')].join(' ').toLowerCase();
    return terms.every(function (t) { return hay.indexOf(t) >= 0; });
  },
  bodyHtml: function (body) { return Common.bodyHtml(body); }
};
(function () {
  Common.renderHeader('knowledge.html');
  var list = document.getElementById('kn-list');
  var search = document.getElementById('kn-search');
  var cat = document.getElementById('kn-category');
  var items = [], backLinks = {};   // backLinks: ナレッジ番号 → 関係するチェック項目

  if (location.hash) search.value = decodeURIComponent(location.hash.slice(1));

  function render() {
    var terms = KnowledgeLogic.terms(search.value);
    var hits = items.filter(function (i) { return KnowledgeLogic.match(i, terms, cat.value); });
    document.getElementById('kn-count').textContent = hits.length + ' / ' + items.length + ' 件';
    list.innerHTML = hits.map(function (i) {
      var back = backLinks[i.id] || [];
      return '<details class="card kn-item"' + (hits.length === 1 ? ' open' : '') + '><summary><div class="kn-title">' + Common.esc(i.id) + ' ' + Common.esc(i.title) + '</div>' +
        '<div><span class="badge">' + Common.esc(i.category) + '</span>' +
        (i.officialCheck && i.officialCheck.indexOf('未') === 0 ? '<span class="badge warn">公式未照合</span>' : '') +
        (i.tags || []).slice(0, 6).map(function (t) { return '<span class="badge">' + Common.esc(t) + '</span>'; }).join('') + '</div></summary>' +
        (back.length ? '<div class="muted">✅ 関係するチェック項目: ' + back.map(function (b) { return Common.esc(b); }).join('、') + '</div>' : '') +
        '<div class="muted">情報の時点: ' + Common.esc(i.infoAsOf) + ' ／ 登録: ' + Common.esc(i.date) + '</div>' +
        '<div class="kn-body">' + KnowledgeLogic.bodyHtml(i.body) + '</div></details>';
    }).join('') || '<div class="card muted">見つかりませんでした</div>';
  }

  // 2026-12-29(PTD-178): 関係するチェック項目は、全種類のチェックシートの雛形から集める
  var tplsLoad = Common.loadSheets().then(function (d) {
    var paths = [];
    d.products.forEach(function (p) { p.sheets.forEach(function (s) { if (paths.indexOf(s.template) < 0) paths.push(s.template); }); });
    return Promise.all(paths.map(function (pth) { return Api.loadJson(pth); }));
  });
  Promise.all([Api.loadJson('data/knowledge.json'), tplsLoad]).then(function (r) {
    items = (r[0] && r[0].items) || [];
    r[1].forEach(function (t) {
      (t ? t.sections : []).forEach(function (s) {
        s.items.forEach(function (it) {
          (it.knowledge || []).forEach(function (k) { (backLinks[k] = backLinks[k] || []).push(it.id); });
        });
      });
    });
    var cats = items.map(function (i) { return i.category; }).filter(function (c, idx, a) { return c && a.indexOf(c) === idx; });
    cat.innerHTML = '<option value="">すべての分類</option>' + cats.map(function (c) { return '<option>' + Common.esc(c) + '</option>'; }).join('');
    render();
  }).catch(function (e) { Common.showError(list, e.message); });

  search.addEventListener('input', render);
  cat.addEventListener('change', render);

  document.getElementById('kn-add').onclick = function () {
    if (!Api.getPassphrase()) { Common.toast('先に⚙設定で合言葉を入れてください'); Common.openSettings(); return; }
    var cats = items.map(function (i) { return i.category; }).filter(function (c, idx, a) { return c && a.indexOf(c) === idx; });
    Common.modal('add-modal', '+ ナレッジを追加',
      '<p class="muted">一般化した内容だけを入れてください(お客様名・案件固有の情報・鍵は入れない)。</p>' +
      '<label>タイトル<br><input type="text" id="add-title" maxlength="200" style="width:100%"></label>' +
      '<label>分類<br><input type="text" id="add-category" list="add-cats" style="width:100%"><datalist id="add-cats">' +
      cats.map(function (c) { return '<option value="' + Common.esc(c) + '">'; }).join('') + '</datalist></label>' +
      '<label>タグ(カンマ区切り)<br><input type="text" id="add-tags" style="width:100%"></label>' +
      '<label>本文(コードは ``` で囲む)<br><textarea id="add-body" rows="8" style="width:100%"></textarea></label>' +
      '<div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn primary" type="button" id="add-submit">追加</button></div>',
      'add-close');
    document.getElementById('add-submit').onclick = function () {
      var p = {
        title: document.getElementById('add-title').value.trim(),
        category: document.getElementById('add-category').value.trim(),
        tags: document.getElementById('add-tags').value,
        body: document.getElementById('add-body').value.trim(),
        sourceCase: ''
      };
      if (!p.title || !p.body) { Common.toast('タイトルと本文を入れてください'); return; }
      var btn = this; btn.disabled = true; btn.textContent = '追加中…';
      Api.save('addKnowledge', p).then(function (r) {
        btn.disabled = false; btn.textContent = '追加';
        if (!r.ok) { Common.toast(r.message); return; }
        items.push({ id: r.id, title: p.title, category: p.category || '未分類', body: p.body,
          tags: p.tags.split(/[,、]/).map(function (t) { return t.trim(); }).filter(String), infoAsOf: '-', date: '今日' });
        document.getElementById('add-modal').classList.remove('open');
        render();
        Common.toast(r.id + ' を追加しました(一覧への反映は数分後)');
      });
    };
  };
})();
