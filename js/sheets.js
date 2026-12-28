// 製品ごとのチェックシートの種類のボタン(押すと、その種類の案件一覧へ)
(function () {
  Common.renderHeader('index.html');
  var key = new URLSearchParams(location.search).get('product');
  var el = document.getElementById('sheet-list');
  Common.loadSheets().then(function (d) {
    var p = d.products.filter(function (x) { return x.key === key; })[0];
    if (!p) throw new Error('チェックシートが見つかりませんでした');
    document.getElementById('product-name').textContent = p.name;
    document.title = p.name + ' のチェックシート';
    el.innerHTML = p.sheets.map(function (s) {
      return '<a class="btn big-btn sheet-btn" href="cases.html?sheet=' + encodeURIComponent(s.id) + '">' + Common.esc(s.name) +
        '<span class="muted">' + Common.esc(s.description || '') + '</span></a>';
    }).join('');
  }).catch(function (e) { Common.showError(el, e.message); });
})();
