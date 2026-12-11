/* © 2026 azaa29457-dot. Все права защищены. Копирование без разрешения автора запрещено (см. LICENSE). */
  /* Устаревшая страница из кэша (старый index.html) — один раз перезагружаемся на свежую версию */
  (function () {
    try {
      var cur = (document.querySelector('meta[name="alibaba-build"]') || {}).content;
      if (!cur || !window.fetch) return;
      fetch('version.json?_=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
        if (!j || !j.v || j.v === cur) return;
        var k = 'alibaba.reload.' + j.v;
        if (sessionStorage.getItem(k)) return;
        sessionStorage.setItem(k, '1');
        location.reload();
      }).catch(function () { });
    } catch (e) { }
  })();
/* Alibaba — запуск. */
(function (root) {
  'use strict';
  var FB = root.FB;
  function boot() {
    if (!FB.subjects.length) {
      document.getElementById('app').innerHTML = _t("<p style=\"padding:2rem;color:#fff\">Не найдено ни одного предмета. Проверьте файлы в папке data и строки &lt;script&gt; в index.html.</p>");
      return;
    }
    var m = /[?&]code=(\d{6})/.exec(location.search);
    if (m) { FB.Player.start(m[1]); return; }
    FB.UI.home();
  }
  function UI_home() { return !FB.Player.active() && !(FB.Host && FB.Host.active && FB.Host.active()) && !!document.querySelector('.home'); }
  // кнопка «назад» в браузере во время игры не должна молча ломать экран
  root.addEventListener('popstate', function () {
    if (FB.Host.active() || FB.Player.active()) return;
    boot();
  });
  // Переключатель языка ҚАЗ / РУС (на главной и на телефоне)
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-lang]');
    if (b && b.getAttribute('data-lang') !== FB.I18N.lang) FB.I18N.set(b.getAttribute('data-lang'));
  });
  if (FB.I18N.lang === 'kk') document.title = _t(document.title);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window);
