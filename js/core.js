/* © 2026 azaa29457-dot. Все права защищены. Копирование без разрешения автора запрещено (см. LICENSE). */
/* TUR TUR GAMES — общее пространство имён и реестр предметов. Загружается первым. */
(function (root) {
  'use strict';
  var FB = root.FB || (root.FB = {});
  FB.subjects = FB.subjects || [];

  /* ---------- Язык сайта: русский или казахский ----------
     Выбор хранится в браузере (alibaba.lang). Ссылка для телефонов несёт ?lang=… — телефоны открываются на языке игры.
     _t('Текст') возвращает перевод; _t('Осталось {0}', [n]) — шаблон целой фразы с подстановками (порядок слов в переводе свой).
     Словарь казахского — js/i18n-kk.js. Смена языка перезагружает страницу. */
  var I = FB.I18N = FB.I18N || { lang: 'ru', kk: {} };
  try {
    var m = /[?&]lang=(kk|ru)\b/.exec(root.location ? root.location.search : '');
    var saved = root.localStorage ? root.localStorage.getItem('alibaba.lang') : null;
    var nav = root.navigator && /^kk/i.test(root.navigator.language || '') ? 'kk' : 'ru';
    I.lang = m ? m[1] : (saved === 'kk' || saved === 'ru' ? saved : nav);
    if (m && root.localStorage) root.localStorage.setItem('alibaba.lang', m[1]);
    if (root.document) root.document.documentElement.lang = I.lang;
  } catch (e) { }
  function fill(t, a) { return String(t).replace(/\{(\d+)\}/g, function (x, i) { return a[i] == null ? '' : a[i]; }); }
  FB.t = root._t = function (s, a) {
    var t = I.lang === 'kk' && Object.prototype.hasOwnProperty.call(I.kk, s) ? I.kk[s] : s;
    return a ? fill(t, a) : t;
  };
  I.set = function (lang) {
    try { root.localStorage.setItem('alibaba.lang', lang); } catch (e) { }
    var href = root.location.href;
    var u = href.replace(/([?&])lang=(?:kk|ru)(&|(?=#)|$)/, function (x, a, c) { return c === '&' ? a : ''; });
    if (u !== href) root.location.replace(u); else root.location.reload();
  };

  function clean(s) { return String(s == null ? '' : s).trim(); }

  /* Казахский перевод вопросов предмета (файлы data/kk/*.js, грузятся только на казахском).
     topics: { idТемы: { title: 'Тақырып', q: [['Сұрақ', 'дұрыс', 'қате', 'қате', 'қате'], …] } } — вопросы в том же порядке, что в русском файле.
     История вопросов остаётся общей: у вопроса сохраняется русский идентификатор (hid). */
  FB.addKk = function (id, data) {
    if (I.lang !== 'kk' || !data || !data.topics) return;
    var s = FB.subjects.filter(function (x) { return x.id === id; })[0];
    if (!s) { console.warn('[TUR TUR GAMES] перевод: нет предмета ' + id); return; }
    var done = 0;
    s.topics.forEach(function (t) {
      var k = data.topics[t.id];
      if (!k) return;
      if (k.title) t.title = clean(k.title);
      if (!Array.isArray(k.q) || k.q.length !== t.q.length) { console.warn('[TUR TUR GAMES] перевод ' + id + '/' + t.id + ': число вопросов не совпадает'); return; }
      var ok = k.q.every(function (row) { return Array.isArray(row) && row.length === 5 && row.every(function (x) { return clean(x); }); });
      if (!ok) { console.warn('[TUR TUR GAMES] перевод ' + id + '/' + t.id + ': вопрос без текста'); return; }
      t.q.forEach(function (qq, i) {
        qq.hid = qq.text + '|' + qq.opts[0];
        qq.text = clean(k.q[i][0]);
        qq.opts = k.q[i].slice(1).map(clean);
      });
      t.kk = true; done++;
    });
    if (done === s.topics.length) s.qlang = 'kk';
  };

  /* Добавляет предмет. Неправильные вопросы пропускаются с предупреждением в консоли,
     чтобы одна опечатка не ломала весь сайт. */
  FB.addSubject = function (subject) {
    try {
      if (!subject || !subject.id || !subject.title || !Array.isArray(subject.topics)) {
        console.warn('[TUR TUR GAMES] Предмет пропущен: нужны id, title и topics', subject);
        return;
      }
      if (FB.subjects.some(function (s) { return s.id === subject.id; })) {
        console.warn('[TUR TUR GAMES] Предмет с id "' + subject.id + '" уже есть — второй пропущен');
        return;
      }
      var topics = [];
      subject.topics.forEach(function (t, ti) {
        if (!t || !t.id || !t.title || !Array.isArray(t.q)) {
          console.warn('[TUR TUR GAMES] ' + subject.title + ': тема №' + (ti + 1) + ' пропущена (нужны id, title, q)');
          return;
        }
        var qs = [];
        t.q.forEach(function (row, qi) {
          var where = _t("{0} / {1} / вопрос №{2}", [subject.title, t.title, (qi + 1)]);
          if (!Array.isArray(row) || row.length !== 6) {
            console.warn('[TUR TUR GAMES] ' + where + ': нужно ровно 6 элементов [сложность, вопрос, верный, неверный, неверный, неверный]');
            return;
          }
          var d = Number(row[0]);
          if (d !== 1 && d !== 2 && d !== 3) { console.warn('[TUR TUR GAMES] ' + where + ': сложность должна быть 1, 2 или 3'); return; }
          var text = clean(row[1]);
          var opts = row.slice(2).map(clean);
          if (!text || opts.some(function (o) { return !o; })) { console.warn('[TUR TUR GAMES] ' + where + ': пустой текст'); return; }
          var uniq = {};
          for (var i = 0; i < opts.length; i++) {
            var k = opts[i].toLowerCase();
            if (uniq[k]) { console.warn('[TUR TUR GAMES] ' + where + ': варианты ответа повторяются'); return; }
            uniq[k] = 1;
          }
          qs.push({ d: d, text: text, opts: opts }); // opts[0] — верный
        });
        if (!qs.length) { console.warn('[TUR TUR GAMES] Тема "' + t.title + '" пропущена: нет правильных вопросов'); return; }
        topics.push({
          id: String(t.id), title: clean(t.title), icon: t.icon || '📘', img: t.img ? String(t.img) : '',
          tags: clean(t.tags), q: qs, subjectId: String(subject.id),
          section: t.section ? clean(t.section) : ''
        });
      });
      if (!topics.length) { console.warn('[TUR TUR GAMES] Предмет "' + subject.title + '" пропущен: нет тем'); return; }
      FB.subjects.push({
        // название и класс — на языке сайта; qlang — язык вопросов (ru, en; kk — когда загружен перевод)
        id: String(subject.id), title: _t(clean(subject.title)), grade: _t(clean(subject.grade)),
        qlang: /^english/i.test(subject.id) ? 'en' : 'ru',
        group: subject.group === 'extra' ? 'extra' : 'school',
        icon: subject.icon || '📚', img: subject.img ? String(subject.img) : '', color: subject.color || '#2FB8FF', topics: topics
      });
    } catch (e) {
      console.error('[TUR TUR GAMES] Ошибка при добавлении предмета', e);
    }
  };

  FB.topicKey = function (subjectId, topicId) { return subjectId + '/' + topicId; };
  FB.findTopic = function (key) {
    var p = String(key).split('/');
    var s = FB.subjects.filter(function (x) { return x.id === p[0]; })[0];
    if (!s) return null;
    var t = s.topics.filter(function (x) { return x.id === p[1]; })[0];
    return t ? { subject: s, topic: t } : null;
  };
})(typeof window !== 'undefined' ? window : globalThis);
