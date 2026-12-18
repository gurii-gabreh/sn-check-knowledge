// 共通: ヘッダー・⚙設定(合言葉)・お知らせ・未保存のままページを離れるときの確認・文字の無害化
var Common = (function () {
  var dirty = false;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function renderHeader(active) {
    var links = [['index.html', '案件'], ['knowledge.html', 'ナレッジ'], ['cautions.html', '⚠ 注意']];
    var nav = links.map(function (l) {
      return '<a href="' + l[0] + '"' + (l[0] === active ? ' class="active"' : '') + '>' + l[1] + '</a>';
    }).join('');
    var h = document.createElement('header');
    h.className = 'site';
    h.innerHTML = '<span class="brand">SN Check &amp; Knowledge</span><nav>' + nav +
      '</nav><button type="button" id="open-settings" aria-label="設定">⚙ 設定</button>';
    document.body.insertBefore(h, document.body.firstChild);

    var bg = document.createElement('div');
    bg.className = 'modal-bg'; bg.id = 'settings-modal';
    bg.innerHTML = '<div class="modal" role="dialog" aria-label="設定"><h2 style="font-size:17px;margin-top:0">⚙ 設定</h2>' +
      '<p class="muted">合言葉はこのブラウザだけに保存されます(リポジトリには置きません)。保存版で使います。</p>' +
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

  return { esc: esc, renderHeader: renderHeader, toast: toast, setDirty: setDirty, showError: showError };
})();
