// 案件一覧の係: チェックシートの種類ごとの案件カードの表示と、新規案件の作成
(function () {
  Common.renderHeader('index.html');
  var sheetId = new URLSearchParams(location.search).get('sheet') || 'servicenow/impl';
  var DEFAULT_SHEET = 'servicenow/impl';   // 種類を記録していない案件は実装チェックシートとして扱う
  var list = document.getElementById('case-list');

  Common.loadSheets().then(function (d) {
    var info = d.byId[sheetId];
    if (!info) throw new Error('チェックシートが見つかりませんでした');
    document.getElementById('crumb').innerHTML = '<a href="index.html">チェックシート</a> › <a href="sheets.html?product=' + encodeURIComponent(info.product.key) + '">' + Common.esc(info.product.name) + '</a>';
    document.getElementById('sheet-title').textContent = info.sheet.name + ' — 案件一覧';
    document.getElementById('preview-link').href = 'case.html?preview=1&sheet=' + encodeURIComponent(sheetId);
    return Api.loadJson('data/cases/index.json');
  }).then(function (data) {
    var cases = ((data && data.cases) || []).filter(function (c) { return (c.sheet || DEFAULT_SHEET) === sheetId; });
    if (!cases.length) {
      list.innerHTML = '<div class="card">案件はまだありません。<br><span class="muted">「+ 新規案件」から作れます。チェックシートのお試し表示も開けます。</span></div>';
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
    if (!Api.getPassphrase()) { Common.toast('先に⚙設定で合言葉を入れてください'); Common.openSettings(); return; }
    Common.modal('new-case-modal', '+ 新規案件',
      '<p class="muted">案件名は一般的な書き方にしてください(お客様名・案件固有の名前は入れない)。例: インシデント自動割当の改修</p>' +
      '<input type="text" id="new-case-name" maxlength="100" style="width:100%" aria-label="案件名">' +
      '<div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn primary" type="button" id="new-case-submit">作成</button></div>',
      'new-case-close');
    document.getElementById('new-case-submit').onclick = function () {
      var name = document.getElementById('new-case-name').value.trim();
      if (!name) { Common.toast('案件名を入れてください'); return; }
      var btn = this; btn.disabled = true; btn.textContent = '作成中…';
      Api.save('createCase', { name: name, sheet: sheetId }).then(function (r) {
        btn.disabled = false; btn.textContent = '作成';
        if (!r.ok) { Common.toast(r.message); if (r.error === 'passphrase') Common.openSettings(); return; }
        // 2026-12-29(PTD-178): GASが種類に未対応(古いまま)だと、種類を無視して実装チェックシートで作られてしまう。
        // 作られた種類を返さない/違う場合は移動せずに知らせる(GASの再デプロイ漏れに気づけるように)
        if (sheetId !== DEFAULT_SHEET && r.sheet !== sheetId) {
          Common.toast('保存先(GAS)が古いため、この種類の案件を正しく作れませんでした。GASを最新のコードで再デプロイしてください(作られた案件 ' + r.caseId + ' は実装チェックシートとして作られています)');
          return;
        }
        location.href = 'case.html?id=' + encodeURIComponent(r.caseId);
      });
    };
  };
})();
