// 窓口係: データの読み込み(GitHub Pagesに置いたJSONを直接読む)と、保存の依頼(②保存版でGASへ送る)
var Api = (function () {
  var PASS_KEY = 'snk_passphrase';
  var GAS_URL_KEY = 'snk_gas_url';

  function loadJson(path) {
    return fetch(path + '?t=' + Date.now(), { cache: 'no-store' }).then(function (res) {
      if (res.status === 404) return null;            // まだファイルが無い
      if (!res.ok) throw new Error('読み込みに失敗しました(HTTP ' + res.status + ')');
      return res.json();
    });
  }
  function getStore(key) { try { return localStorage.getItem(key) || ''; } catch (e) { return ''; } }
  function setStore(key, val) { try { if (val) localStorage.setItem(key, val); else localStorage.removeItem(key); } catch (e) { /* 保存できない環境では何もしない */ } }

  // ②保存版で実装する(今は仮版①のため未対応)
  function save(action, payload) {
    return Promise.resolve({ ok: false, error: '保存は「保存版」で使えるようになります(仮版①は見るだけです)' });
  }

  return {
    loadJson: loadJson, save: save,
    getPassphrase: function () { return getStore(PASS_KEY); },
    setPassphrase: function (v) { setStore(PASS_KEY, v); },
    getGasUrl: function () { return getStore(GAS_URL_KEY); },
    setGasUrl: function (v) { setStore(GAS_URL_KEY, v); }
  };
})();
