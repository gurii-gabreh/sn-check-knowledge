// ナレッジの係: 検索(空白で区切った全部の言葉を含むもの)・分類の絞り込み・本文の表示
var KnowledgeLogic = {
  terms: function (q) { return String(q || '').toLowerCase().split(/[\s\u3000]+/).filter(Boolean); },
  match: function (item, terms, category) {
    if (category && item.category !== category) return false;
    var hay = [item.id, item.title, item.body, (item.tags || []).join(' ')].join(' ').toLowerCase();
    return terms.every(function (t) { return hay.indexOf(t) >= 0; });
  },
  // 本文の表示: ```で囲まれた部分はコードとして等幅で出す(それ以外は文字のまま)
  bodyHtml: function (body) {
    return String(body || '').split(/```[a-zA-Z]*\n?/).map(function (part, i) {
      return i % 2 ? '<pre><code>' + Common.esc(part) + '</code></pre>' : Common.esc(part);
    }).join('');
  }
};
(function () {
  Common.renderHeader('knowledge.html');
  var list = document.getElementById('kn-list');
  var search = document.getElementById('kn-search');
  var cat = document.getElementById('kn-category');
  var items = [];

  function render() {
    var terms = KnowledgeLogic.terms(search.value);
    var hits = items.filter(function (i) { return KnowledgeLogic.match(i, terms, cat.value); });
    document.getElementById('kn-count').textContent = hits.length + ' / ' + items.length + ' 件';
    list.innerHTML = hits.map(function (i) {
      return '<details class="card kn-item"><summary><div class="kn-title">' + Common.esc(i.id) + ' ' + Common.esc(i.title) + '</div>' +
        '<div><span class="badge">' + Common.esc(i.category) + '</span>' +
        (i.officialCheck && i.officialCheck.indexOf('未') === 0 ? '<span class="badge warn">公式未照合</span>' : '') +
        (i.tags || []).slice(0, 6).map(function (t) { return '<span class="badge">' + Common.esc(t) + '</span>'; }).join('') + '</div></summary>' +
        '<div class="muted">情報の時点: ' + Common.esc(i.infoAsOf) + ' ／ 登録: ' + Common.esc(i.date) + '</div>' +
        '<div class="kn-body">' + KnowledgeLogic.bodyHtml(i.body) + '</div></details>';
    }).join('') || '<div class="card muted">見つかりませんでした</div>';
  }

  Api.loadJson('data/knowledge.json').then(function (d) {
    items = (d && d.items) || [];
    var cats = items.map(function (i) { return i.category; }).filter(function (c, idx, a) { return c && a.indexOf(c) === idx; });
    cat.innerHTML = '<option value="">すべての分類</option>' + cats.map(function (c) { return '<option>' + Common.esc(c) + '</option>'; }).join('');
    render();
  }).catch(function (e) { Common.showError(list, e.message); });

  search.addEventListener('input', render);
  cat.addEventListener('change', render);
  document.getElementById('kn-add').onclick = function () { Common.toast('ナレッジの追加は「保存版」で使えるようになります'); };
})();
