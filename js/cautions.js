// 注意ページの係(機能⑦): キーワードのボタンを押すと、そのキーワードのチェック項目とナレッジを表示
(function () {
  Common.renderHeader('cautions.html');
  var btns = document.getElementById('kw-buttons');
  var itemsEl = document.getElementById('caution-items');
  var knEl = document.getElementById('caution-knowledge');
  var tpl, kn;

  function show(word) {
    Array.prototype.forEach.call(btns.children, function (b) { b.classList.toggle('active', b.dataset.kw === word); });
    var items = [];
    tpl.sections.forEach(function (s) { s.items.forEach(function (i) { if ((i.keywords || []).indexOf(word) >= 0) items.push({ s: s.title, i: i }); }); });
    itemsEl.innerHTML = '<h2 style="font-size:16px">✅ チェック項目(' + items.length + ')</h2>' + (items.map(function (x) {
      var rel = x.i.knowledge || [];
      return '<div class="card"><span class="badge">' + Common.esc(x.s) + '</span><span class="id muted">' + Common.esc(x.i.id) + '</span> ' + Common.esc(x.i.text) +
        (rel.length ? ' <button type="button" class="btn rel-btn" data-ids="' + Common.esc(rel.join(',')) + '" data-id="' + Common.esc(x.i.id) + '" style="padding:2px 8px;font-size:12px">📘 ' + rel.length + '</button>' : '') + '</div>';
    }).join('') || '<div class="card muted">ありません</div>');
    var ks = kn.items.filter(function (i) { return (i.keywords || []).indexOf(word) >= 0; });
    knEl.innerHTML = '<h2 style="font-size:16px">📘 ナレッジ(' + ks.length + ')</h2>' + (ks.map(function (i) {
      return '<a class="card" style="display:block;color:inherit;text-decoration:none" href="knowledge.html#' + encodeURIComponent(i.id) + '"><span class="muted">' + Common.esc(i.id) + '</span> ' + Common.esc(i.title) + '</a>';
    }).join('') || '<div class="card muted">ありません</div>');
  }

  Promise.all([Api.loadJson('data/template.json'), Api.loadJson('data/knowledge.json')]).then(function (r) {
    tpl = r[0]; kn = r[1];
    btns.innerHTML = (tpl.keywordList || []).map(function (w) {
      return '<button type="button" class="btn kw-btn" data-kw="' + Common.esc(w) + '">' + Common.esc(w) + '</button>';
    }).join('');
    btns.addEventListener('click', function (e) { var b = e.target.closest('.kw-btn'); if (b) show(b.dataset.kw); });
    itemsEl.addEventListener('click', function (e) {
      var b = e.target.closest('.rel-btn'); if (b) Common.showRelatedKnowledge(b.dataset.ids.split(','), b.dataset.id);
    });
  }).catch(function (e) { Common.showError(btns, e.message); });
})();
