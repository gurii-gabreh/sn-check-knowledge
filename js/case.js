// チェックシートの係(仮版①: ?preview=1 で雛形のお試し表示。保存は保存版で対応)
var CaseLogic = {
  // 進み具合を数える(チェック済み数/全項目数)
  progress: function (sections) {
    var total = 0, checked = 0;
    sections.forEach(function (s) { s.items.forEach(function (i) { total++; if (i.checked) checked++; }); });
    return { checked: checked, total: total };
  }
};
(function () {
  Common.renderHeader('index.html');
  var params = new URLSearchParams(location.search);
  var id = params.get('id');
  var preview = params.get('preview') === '1';
  var root = document.getElementById('sheet');
  var titleEl = document.getElementById('case-title');
  var badge = document.getElementById('unsaved-badge');
  var saveBtn = document.getElementById('save-btn');
  var sections = [];

  function render() {
    root.innerHTML = sections.map(function (s, si) {
      var p = CaseLogic.progress([s]);
      return '<details class="section" open><summary><span>' + Common.esc(s.title) + '</span><span class="muted">' + p.checked + '/' + p.total + '</span></summary>' +
        (s.items.length ? s.items.map(function (it, ii) {
          return '<label class="check-item"><input type="checkbox" data-s="' + si + '" data-i="' + ii + '"' + (it.checked ? ' checked' : '') + '>' +
            '<span><span class="id">' + Common.esc(it.id) + '</span>' + Common.esc(it.text) + '</span></label>';
        }).join('') : '<div class="check-item muted">項目はまだありません</div>') + '</details>';
    }).join('');
    var p = CaseLogic.progress(sections);
    document.getElementById('progress-text').textContent = p.checked + '/' + p.total;
  }

  root.addEventListener('change', function (e) {
    var t = e.target; if (!t.dataset || t.dataset.s === undefined) return;
    sections[t.dataset.s].items[t.dataset.i].checked = t.checked;
    badge.style.display = 'inline-block';
    Common.setDirty(true);
    render();
  });

  saveBtn.onclick = function () {
    Api.save('saveCase', {}).then(function (r) { if (!r.ok) Common.toast(r.error); });
  };
  document.getElementById('history-btn').onclick = function () {
    Common.toast(preview ? 'お試し表示には保存履歴がありません' : '保存履歴は「保存版」で表示されます');
  };

  var load = preview
    ? Api.loadJson('data/template.json').then(function (t) {
        titleEl.textContent = 'チェックシート(お試し表示・保存されません)';
        return t.sections.map(function (s) {
          return { title: s.title, items: s.items.map(function (i) { return { id: i.id, text: i.text, checked: false }; }) };
        });
      })
    : Api.loadJson('data/cases/' + encodeURIComponent(id || '') + '.json').then(function (c) {
        if (!c) throw new Error('案件が見つかりませんでした');
        titleEl.textContent = c.name;
        return c.sections;
      });
  load.then(function (s) { sections = s; render(); })
      .catch(function (e) { Common.showError(root, e.message); });
})();
