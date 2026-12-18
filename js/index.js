// 案件一覧の係
(function () {
  Common.renderHeader('index.html');
  var list = document.getElementById('case-list');
  Api.loadJson('data/cases/index.json').then(function (data) {
    var cases = (data && data.cases) || [];
    if (!cases.length) {
      list.innerHTML = '<div class="card">案件はまだありません。<br><span class="muted">案件の作成は「保存版」で使えるようになります。今はチェックシートのお試し表示を開けます。</span></div>';
      return;
    }
    list.innerHTML = cases.map(function (c) {
      var pct = c.total ? Math.round(c.checked / c.total * 100) : 0;
      return '<a class="card" style="display:block;text-decoration:none;color:inherit" href="case.html?id=' + encodeURIComponent(c.id) + '">' +
        '<div class="kn-title">' + Common.esc(c.name) + '</div>' +
        '<div class="muted">作成 ' + Common.esc(c.createdAt) + ' ／ 最終保存 ' + Common.esc(c.lastSavedAt || '-') + ' ／ ' + c.checked + '/' + c.total + '</div>' +
        '<div class="progress"><span style="width:' + pct + '%"></span></div></a>';
    }).join('');
  }).catch(function (e) { Common.showError(list, e.message); });

  document.getElementById('new-case').onclick = function () {
    Common.toast('案件の作成は「保存版」で使えるようになります');
  };
})();
