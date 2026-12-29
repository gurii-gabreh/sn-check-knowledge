// チェックシートの係: 表示・チェック・保存・保存履歴・関連ナレッジの呼び出し
// ?preview=1 は雛形のお試し表示(保存しない)。?id=案件ID はGAS経由で最新を読む(Pagesの反映遅れ対策)
var CaseLogic = {
  progress: function (sections) {
    var total = 0, checked = 0;
    sections.forEach(function (s) { s.items.forEach(function (i) { total++; if (i.checked) checked++; }); });
    return { checked: checked, total: total };
  },
  checksOf: function (sections) {
    var m = {};
    sections.forEach(function (s) { s.items.forEach(function (i) { m[i.id] = !!i.checked; }); });
    return m;
  }
};
(function () {
  Common.renderHeader('index.html',
    '<div class="save-area"><span class="muted">進み具合 <span id="progress-text">-</span></span>' +
    '<span class="badge warn" id="unsaved-badge" style="display:none">未保存</span>' +
    '<button class="btn primary" type="button" id="save-btn">保存</button></div>');
  var params = new URLSearchParams(location.search);
  var id = params.get('id');
  var preview = params.get('preview') === '1' || !id;
  var root = document.getElementById('sheet');
  var titleEl = document.getElementById('case-title');
  var badge = document.getElementById('unsaved-badge');
  var saveBtn = document.getElementById('save-btn');
  var sections = [], history = [], sha = null, links = {};

  function setUnsaved(v) { badge.style.display = v ? 'inline-block' : 'none'; Common.setDirty(v); }

  function render() {
    root.innerHTML = sections.map(function (s, si) {
      var p = CaseLogic.progress([s]);
      return '<details class="section" open><summary><span>' + Common.esc(s.title) + '</span><span class="muted">' + p.checked + '/' + p.total + '</span></summary>' +
        (s.items.length ? s.items.map(function (it, ii) {
          var rel = links[it.id] || [];
          return '<div class="check-item" data-id="' + Common.esc(it.id) + '"><input type="checkbox" id="c-' + si + '-' + ii + '" data-s="' + si + '" data-i="' + ii + '"' + (it.checked ? ' checked' : '') + '>' +
            '<label for="c-' + si + '-' + ii + '" style="flex:1"><span class="id">' + Common.esc(it.id) + '</span>' + Common.esc(it.text) + '</label>' +
            (rel.length ? '<button type="button" class="btn rel-btn" data-id="' + Common.esc(it.id) + '" style="padding:2px 8px;font-size:12px;flex:none">📘 ' + rel.length + '</button>' : '') + '</div>';
        }).join('') : '<div class="check-item muted">項目はまだありません</div>') + '</details>';
    }).join('');
    var p = CaseLogic.progress(sections);
    document.getElementById('progress-text').textContent = p.checked + '/' + p.total;
  }

  root.addEventListener('change', function (e) {
    var t = e.target; if (!t.dataset || t.dataset.s === undefined) return;
    sections[t.dataset.s].items[t.dataset.i].checked = t.checked;
    setUnsaved(true);
    render();
  });
  root.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.rel-btn'); if (!b) return;
    e.preventDefault();
    Common.showRelatedKnowledge(links[b.dataset.id] || [], b.dataset.id);
  });

  saveBtn.onclick = function () {
    if (preview) { Common.toast('お試し表示は保存されません。案件を作ると保存できます'); return; }
    if (!Api.getPassphrase()) { Common.toast('先に⚙設定で合言葉を入れてください'); Common.openSettings(); return; }
    saveBtn.disabled = true; saveBtn.textContent = '保存中…';
    Api.save('saveCase', { caseId: id, sha: sha, checks: CaseLogic.checksOf(sections) }).then(function (r) {
      saveBtn.disabled = false; saveBtn.textContent = '保存';
      if (!r.ok) { Common.toast(r.message); return; }
      sections = r.case.sections; history = r.case.history || []; sha = r.sha;
      setUnsaved(false); render();
      Common.toast('保存しました(' + r.savedAt + ')');
    });
  };

  document.getElementById('history-btn').onclick = function () {
    var html = preview ? '<div class="muted">お試し表示には保存履歴がありません</div>' :
      (history.length ? '<ul id="history-list" style="padding-left:18px;margin:0">' + history.map(function (h) {
        return '<li>' + Common.esc(h.savedAt) + ' ／ ' + h.changed + '件変更</li>';
      }).join('') + '</ul>' : '<div id="history-list" class="muted">まだ保存されていません</div>');
    if (preview) html = '<div id="history-list">' + html + '</div>';
    Common.modal('history-modal', '🕒 保存履歴', html, 'history-close');
  };

  // 2026-12-29(PTD-178): チェックシートの種類ごとに雛形を読む。お試し表示は ?sheet=、案件は案件ファイルの sheet(無ければ実装チェックシート)
  var DEFAULT_SHEET = 'servicenow/impl';
  var sheetsLoad = Common.loadSheets();
  function templateOf(sheetId) {
    return sheetsLoad.then(function (d) {
      var info = d.byId[sheetId || DEFAULT_SHEET];
      if (!info) throw new Error('チェックシートの種類が見つかりません: ' + sheetId);
      var crumb = document.querySelector('.crumb');
      if (crumb) crumb.innerHTML = '<a href="index.html">チェックシート</a> › <a href="sheets.html?product=' + encodeURIComponent(info.product.key) + '">' +
        Common.esc(info.product.name) + '</a> › <a href="cases.html?sheet=' + encodeURIComponent(info.sheet.id) + '">' + Common.esc(info.sheet.name) + '</a>';
      return Api.loadJson(info.sheet.template).then(function (t) {
        t.sections.forEach(function (s) { s.items.forEach(function (i) { links[i.id] = i.knowledge || []; }); });
        return { tpl: t, info: info };
      });
    });
  }
  var load = preview
    ? templateOf(params.get('sheet')).then(function (x) {
        var t = x.tpl;
        titleEl.textContent = x.info.sheet.name + '(お試し表示・保存されません)';
        return t.sections.map(function (s) {
          return { title: s.title, items: s.items.map(function (i) { return { id: i.id, text: i.text, checked: false }; }) };
        });
      })
    : Promise.resolve().then(function () {
        if (!Api.hasGasUrl()) throw new Error('保存先(GAS)のURLが設定されていないため、案件を開けません');
        return Api.read('getCase', { caseId: id });
      }).then(function (r) {
        if (!r.ok) throw new Error(r.message);
        return templateOf(r.case.sheet).then(function () { return r; });
      }).then(function (r) {
        titleEl.textContent = r.case.name;
        history = r.case.history || []; sha = r.sha;
        return r.case.sections;
      });
  load.then(function (s) { sections = s; render(); })
      .catch(function (e) { Common.showError(root, e.message); });
})();
