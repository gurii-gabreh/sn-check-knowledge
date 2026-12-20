// 窓口係: データの読み込み(GitHub Pagesに置いたJSONを直接読む)と、GASへの依頼(保存・最新の読み込み)
var Api = (function () {
  var PASS_KEY = 'snk_passphrase';
  var GAS_URL_KEY = 'snk_gas_url';
  var MESSAGES = {
    passphrase: '合言葉が違うか、設定されていません(⚙設定で確認してください)',
    conflict: '他の端末で先に保存されています。ページを開き直してから、もう一度チェックしてください',
    notfound: 'データが見つかりませんでした',
    invalid: '入力内容を確認してください',
    server: '保存先でエラーが起きました。少し待ってからもう一度試してください',
    network: '通信できませんでした。電波の状態を確認して、もう一度試してください',
    nourl: '保存先(GAS)のURLが設定されていません'
  };

  function loadJson(path) {
    return fetch(path + '?t=' + Date.now(), { cache: 'no-store' }).then(function (res) {
      if (res.status === 404) return null;            // まだファイルが無い
      if (!res.ok) throw new Error('読み込みに失敗しました(HTTP ' + res.status + ')');
      return res.json();
    });
  }
  function getStore(key) { try { return localStorage.getItem(key) || ''; } catch (e) { return ''; } }
  function setStore(key, val) { try { if (val) localStorage.setItem(key, val); else localStorage.removeItem(key); } catch (e) { /* 保存できない環境では何もしない */ } }
  function gasUrl() { return getStore(GAS_URL_KEY) || (window.SNK_CONFIG && SNK_CONFIG.gasUrl) || ''; }

  // GASへ依頼を送る。本文は文字列で送る(Content-Typeがtext/plainになり、ブラウザの事前確認が不要な送り方)
  function call(action, payload, withPass) {
    var url = gasUrl();
    if (!url) return Promise.resolve({ ok: false, error: 'nourl', message: MESSAGES.nourl });
    var req = { action: action, payload: payload || {} };
    if (withPass) req.passphrase = getStore(PASS_KEY);
    return fetch(url, { method: 'POST', body: JSON.stringify(req) })
      .then(function (res) { return res.json(); })
      .catch(function () { return { ok: false, error: 'network' }; })
      .then(function (r) {
        if (!r || !r.ok) { r = r || {}; r.ok = false; r.message = MESSAGES[r.error] || MESSAGES.server; }
        return r;
      });
  }

  return {
    loadJson: loadJson,
    save: function (action, payload) { return call(action, payload, true); },
    read: function (action, payload) { return call(action, payload, false); },
    hasGasUrl: function () { return !!gasUrl(); },
    getPassphrase: function () { return getStore(PASS_KEY); },
    setPassphrase: function (v) { setStore(PASS_KEY, v); }
  };
})();
