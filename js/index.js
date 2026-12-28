// トップ画面: 製品・仕様のボタン(押すと、その製品のチェックシートの種類へ)
(function () {
  Common.renderHeader('index.html');
  var el = document.getElementById('product-list');
  Common.loadSheets().then(function (d) {
    el.innerHTML = d.products.map(function (p) {
      return '<a class="btn big-btn product-btn" href="sheets.html?product=' + encodeURIComponent(p.key) + '">' + Common.esc(p.name) +
        '<span class="muted">' + Common.esc(p.description || '') + '(' + p.sheets.length + '種類)</span></a>';
    }).join('') || '<div class="card muted">チェックシートがありません</div>';
  }).catch(function (e) { Common.showError(el, e.message); });
})();
