/* © 2026 azaa29457-dot. Все права защищены. Копирование без разрешения автора запрещено (см. LICENSE). */
/* Alibaba — звуки, музыка, конфетти и мелкие эффекты.
   Всё звучание синтезируется в браузере (Web Audio), звуковых файлов нет — сайт работает и без интернета.
   Три набора звуков:
   • «bk» — зимние мелодии и эффекты для рыбалки, сундуков и серверов.
   • «bz» — открытие плиток, таймер и звуки 17 бонусов.
   • «kh» — в духе Kahoot: музыка в лобби и во время вопроса, «приготовьтесь», гонг по окончании времени,
     таблица лидеров, барабанная дробь и фанфары на пьедестале.
   Мелодии и звуки придуманы для этого сайта: записи Kahoot и Baamboozle принадлежат их владельцам. */
(function (root) {
  'use strict';
  var FB = root.FB || (root.FB = {});
  var FX = {};
  var ctx = null, bus = null;
  var muted = false, musicOn = true, pack = 'bz';
  var MASTER = 0.9;
  try {
    muted = localStorage.getItem('alibaba.muted') === '1';
    musicOn = localStorage.getItem('alibaba.music') !== '0';
  } catch (e) { }

  FX.isMuted = function () { return muted; };
  FX.setMuted = function (m) {
    muted = !!m;
    if(muted)endFlightSound();
    try { localStorage.setItem('alibaba.muted', muted ? '1' : '0'); } catch (e) { }
    if (ctx && bus) {
      var t = ctx.currentTime;
      bus.out.gain.cancelScheduledValues(t);
      bus.out.gain.setTargetAtTime(muted ? 0 : MASTER, t, 0.03);
    }
    syncMusic();
  };
  FX.isMusicOn = function () { return musicOn; };
  FX.setMusicOn = function (on) {
    musicOn = !!on;
    try { localStorage.setItem('alibaba.music', musicOn ? '1' : '0'); } catch (e) { }
    syncMusic();
  };
  /* Набор звуков активного режима */
  FX.setPack = function (p) { pack = p === 'bk' || p === 'kh' ? p : 'bz'; };
  FX.pack = function () { return pack; };

  /* ---------- Звуковой тракт: эффекты и музыка → компрессор → динамики, плюс общая реверберация ---------- */
  function graph(c) {
    var comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 3.5; comp.attack.value = 0.003; comp.release.value = 0.25;
    var out = c.createGain(); out.gain.value = muted ? 0 : MASTER;
    out.connect(comp); comp.connect(c.destination);
    var sfx = c.createGain(); sfx.connect(out);
    var mus = c.createGain(); mus.gain.value = 0.32; mus.connect(out);
    var conv = c.createConvolver(); conv.buffer = impulse(c, 1.9);
    var verb = c.createGain(); verb.gain.value = 0.9; verb.connect(conv); conv.connect(out);
    return { out: out, sfx: sfx, mus: mus, verb: verb };
  }
  function impulse(c, sec) {
    var len = Math.floor(c.sampleRate * sec), b = c.createBuffer(2, len, c.sampleRate), pre = Math.floor(c.sampleRate * 0.012);
    for (var ch = 0; ch < 2; ch++) {
      var d = b.getChannelData(ch);
      for (var i = 0; i < len; i++) d[i] = i < pre ? 0 : (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
    }
    return b;
  }
  FX.unlock = function () {
    try {
      if (!ctx) {
        var AC = root.AudioContext || root.webkitAudioContext;
        if (!AC) return;
        ctx = new AC();
        bus = graph(ctx);
        ctx.onstatechange = function () { syncMusic(); };
      }
      if (ctx.state === 'suspended') { var p = ctx.resume(); if (p && p.then) p.then(syncMusic, function () { }); }
      syncMusic();
    } catch (e) { }
  };
  // Браузер разрешает звук только после первого нажатия — включаем его при любом касании или клавише
  function firstGesture() { FX.unlock(); }
  if (root.document) {
    ['pointerdown', 'touchend', 'click', 'keydown'].forEach(function (ev) { root.document.addEventListener(ev, firstGesture, true); });
  }

  /* ---------- Голоса ---------- */
  function mf(n) { return 440 * Math.pow(2, (n - 69) / 12); }
  function route(g, o) {
    g.connect(o.dest || bus.sfx);
    if (o.wet) { var w = ctx.createGain(); w.gain.value = o.wet; g.connect(w); w.connect(bus.verb); }
  }
  function env(g, t, a, vol, hold, dur) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + a);
    if (hold > 0) g.gain.setValueAtTime(vol, t + a + Math.min(hold, Math.max(0, dur - a - 0.02)));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }
  /* Осциллятор: f — частота, to — куда скользит, lp — фильтр, vib — вибрато */
  function osc(o) {
    var t = o.t, dur = o.dur || 0.2, a = o.a != null ? o.a : 0.005;
    var v = ctx.createOscillator(), g = ctx.createGain(), node = v;
    v.type = o.type || 'sine';
    v.frequency.setValueAtTime(o.f, t);
    if (o.to) v.frequency.exponentialRampToValueAtTime(o.to, t + (o.slideT || dur));
    if (o.det) v.detune.setValueAtTime(o.det, t);
    if (o.vib) {
      var l = ctx.createOscillator(), lg = ctx.createGain();
      l.frequency.setValueAtTime(o.vib, t); lg.gain.setValueAtTime(o.vibDepth || o.f * 0.02, t);
      l.connect(lg); lg.connect(v.frequency); l.start(t); l.stop(t + dur + 0.05);
    }
    if (o.lp) {
      var fl = ctx.createBiquadFilter();
      fl.type = o.ft || 'lowpass'; fl.Q.setValueAtTime(o.q || 0.7, t);
      fl.frequency.setValueAtTime(o.lp, t);
      if (o.lpTo) fl.frequency.exponentialRampToValueAtTime(o.lpTo, t + (o.lpT || dur));
      v.connect(fl); node = fl;
    }
    env(g, t, a, o.vol || 0.2, o.hold || 0, dur);
    node.connect(g); route(g, o);
    v.start(t); v.stop(t + dur + 0.05);
  }
  var NB = null;
  function nbuf() {
    if (NB && NB.sampleRate === ctx.sampleRate) return NB;
    var len = ctx.sampleRate * 2, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return (NB = b);
  }
  /* Шум через фильтр: ft — тип фильтра, f → to — частота */
  function noise(o) {
    var t = o.t, dur = o.dur || 0.2;
    var src = ctx.createBufferSource(); src.buffer = nbuf(); src.loop = true;
    var fl = ctx.createBiquadFilter(), g = ctx.createGain();
    fl.type = o.ft || 'bandpass'; fl.Q.setValueAtTime(o.q != null ? o.q : 1, t);
    fl.frequency.setValueAtTime(o.f || 1000, t);
    if (o.to) fl.frequency.exponentialRampToValueAtTime(o.to, t + (o.toT || dur));
    env(g, t, o.a || 0.003, o.vol || 0.2, o.hold || 0, dur);
    src.connect(fl); fl.connect(g); route(g, o);
    src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.05);
  }
  /* FM-колокольчик */
  function bell(t, f, vol, dur, o) {
    o = o || {};
    var car = ctx.createOscillator(), mod = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain();
    car.frequency.setValueAtTime(f, t); mod.frequency.setValueAtTime(f * (o.ratio || 3.5), t);
    mg.gain.setValueAtTime(f * (o.index || 2), t); mg.gain.exponentialRampToValueAtTime(f * 0.04 + 1, t + dur * 0.5);
    mod.connect(mg); mg.connect(car.frequency);
    env(g, t, 0.003, vol, 0, dur);
    car.connect(g); route(g, { dest: o.dest, wet: o.wet != null ? o.wet : 0.22 });
    car.start(t); mod.start(t); car.stop(t + dur + 0.05); mod.stop(t + dur + 0.05);
  }
  function marimba(t, f, vol, o) {
    o = o || {};
    osc({ t: t, f: f, dur: o.dur || 0.45, type: 'sine', vol: vol, a: 0.002, dest: o.dest, wet: o.wet != null ? o.wet : 0.16 });
    osc({ t: t, f: f * 4, dur: 0.07, type: 'sine', vol: vol * 0.3, a: 0.001, dest: o.dest });
    osc({ t: t, f: f * 9.2, dur: 0.025, type: 'sine', vol: vol * 0.1, a: 0.001, dest: o.dest });
  }
  function pluck(t, f, vol, o) {
    o = o || {};
    var d = o.dur || 0.2;
    osc({ t: t, f: f, dur: d, type: 'sawtooth', vol: vol, a: 0.003, lp: o.cut || 2600, lpTo: 260, lpT: d, q: 2, dest: o.dest, wet: o.wet });
  }
  function bass(t, f, dur, vol, o) {
    o = o || {};
    osc({ t: t, f: f, dur: dur, type: 'square', vol: vol * 0.55, a: 0.004, hold: dur * 0.4, lp: 1100, lpTo: 240, lpT: dur, q: 3, dest: o.dest });
    osc({ t: t, f: f, dur: dur, type: 'sine', vol: vol, a: 0.004, hold: dur * 0.5, dest: o.dest });
  }
  function brass(t, f, dur, vol, o) {
    o = o || {};
    [0, 9].forEach(function (det) {
      osc({ t: t, f: f, det: det, dur: dur, type: 'sawtooth', vol: vol * 0.6, a: 0.03, hold: dur * 0.6, lp: 800, lpTo: 2600, lpT: 0.07, q: 1, dest: o.dest, wet: o.wet != null ? o.wet : 0.2 });
    });
  }
  function trombone(t, f, dur, wobble) {
    var v = ctx.createOscillator(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    v.type = 'sawtooth'; v.frequency.setValueAtTime(f, t);
    if (wobble) {
      var l = ctx.createOscillator(), lg = ctx.createGain();
      l.frequency.setValueAtTime(5.5, t); lg.gain.setValueAtTime(0.0001, t); lg.gain.linearRampToValueAtTime(f * 0.03, t + 0.25);
      l.connect(lg); lg.connect(v.frequency); l.start(t); l.stop(t + dur + 0.05);
    }
    fl.type = 'lowpass'; fl.Q.setValueAtTime(4, t);
    fl.frequency.setValueAtTime(320, t); fl.frequency.exponentialRampToValueAtTime(1300, t + 0.09); fl.frequency.exponentialRampToValueAtTime(520, t + dur);
    env(g, t, 0.03, 0.22, dur * 0.55, dur);
    v.connect(fl); fl.connect(g); route(g, { wet: 0.15 });
    v.start(t); v.stop(t + dur + 0.05);
  }
  /* Ударные */
  function kick(t, vol, dest) {
    osc({ t: t, f: 150, to: 44, slideT: 0.11, dur: 0.34, type: 'sine', vol: vol || 0.5, a: 0.002, dest: dest });
    noise({ t: t, dur: 0.018, vol: (vol || 0.5) * 0.25, ft: 'highpass', f: 2500, dest: dest });
  }
  function snare(t, vol, dest, wet) {
    noise({ t: t, dur: 0.17, vol: vol || 0.2, ft: 'bandpass', f: 1900, q: 0.6, dest: dest, wet: wet });
    osc({ t: t, f: 210, to: 150, dur: 0.09, type: 'triangle', vol: (vol || 0.2) * 0.7, a: 0.001, dest: dest });
  }
  function clap(t, vol, dest, wet) {
    for (var k = 0; k < 3; k++) noise({ t: t + k * 0.011, dur: 0.03, vol: vol, ft: 'bandpass', f: 1300, q: 0.9, dest: dest });
    noise({ t: t + 0.03, dur: 0.2, vol: vol * 0.55, ft: 'bandpass', f: 1150, q: 0.8, dest: dest, wet: wet });
  }
  function hat(t, vol, open, dest) { noise({ t: t, dur: open ? 0.24 : 0.045, vol: vol || 0.06, ft: 'highpass', f: 7600, q: 0.5, dest: dest }); }
  function crash(t, vol, dur, dest) {
    dur = dur || 2;
    noise({ t: t, dur: dur, vol: vol || 0.22, ft: 'highpass', f: 4200, q: 0.3, a: 0.002, dest: dest, wet: dest ? 0 : 0.35 });
    [3150, 4730, 6290].forEach(function (f) { osc({ t: t, f: f, dur: dur * 0.5, type: 'square', vol: (vol || 0.22) * 0.06, a: 0.002, lp: 9000, ft: 'highpass', dest: dest }); });
  }
  function tom(t, f, vol, dest) { osc({ t: t, f: f * 1.7, to: f, slideT: 0.07, dur: 0.32, type: 'sine', vol: vol || 0.3, a: 0.002, dest: dest, wet: dest ? 0 : 0.12 }); }
  function wood(t, f, vol, dest) {
    osc({ t: t, f: f, dur: 0.07, type: 'sine', vol: vol, a: 0.001, dest: dest });
    noise({ t: t, dur: 0.018, vol: vol * 0.3, ft: 'bandpass', f: f * 2.4, q: 3, dest: dest });
  }
  /* Барабанная дробь: нарастает от v0 до v1 */
  function roll(t, dur, v0, v1, dest) {
    for (var x = 0; x < dur; x += 0.042) {
      var k = x / dur, v = v0 + (v1 - v0) * k * k;
      noise({ t: t + x, dur: 0.09, vol: v, ft: 'bandpass', f: 2000, q: 0.7, dest: dest });
      osc({ t: t + x, f: 190, dur: 0.05, type: 'triangle', vol: v * 0.45, a: 0.001, dest: dest });
    }
  }
  function whoosh(t, dur, f0, f1, vol) { noise({ t: t, dur: dur, vol: vol || 0.12, ft: 'bandpass', f: f0, to: f1, q: 1.1, a: dur * 0.4 }); }
  function sparkle(t, dur, vol) {
    var notes = [96, 98, 100, 103, 105, 108];
    for (var i = 0; i < 9; i++) bell(t + Math.random() * dur, mf(notes[Math.floor(Math.random() * notes.length)]), vol * (0.6 + Math.random() * 0.4), 0.5, { ratio: 2.01, index: 1.2, wet: 0.35 });
  }
  function applause(t, dur, vol) {
    var n = Math.round(dur * 70);
    for (var i = 0; i < n; i++) {
      var x = Math.pow(Math.random(), 1.3) * dur;
      var v = (0.05 + Math.random() * 0.11) * (1 - x / (dur * 1.1)) * (vol || 1);
      if (v > 0.002) noise({ t: t + x, dur: 0.045, vol: v, ft: 'bandpass', f: 1200 + Math.random() * 1800, q: 1.2, a: 0.001 });
    }
  }
  function cheer(t, dur, vol) {
    noise({ t: t, dur: dur, vol: (vol || 1) * 0.2, ft: 'bandpass', f: 700, to: 1250, toT: 0.6, q: 1.4, a: 0.4, hold: dur * 0.4, wet: 0.2 });
    noise({ t: t + 0.05, dur: dur * 0.9, vol: (vol || 1) * 0.08, ft: 'bandpass', f: 2600, q: 2, a: 0.4, hold: dur * 0.3 });
  }
  function coin(t, vol) {
    osc({ t: t, f: mf(83), dur: 0.08, type: 'square', vol: vol, a: 0.001, lp: 5000 });
    osc({ t: t + 0.07, f: mf(88), dur: 0.32, type: 'square', vol: vol, a: 0.001, lp: 5000, wet: 0.15 });
  }
  function boing(t, f, vol) { osc({ t: t, f: f * 0.6, to: f, slideT: 0.05, dur: 0.38, type: 'sine', vol: vol, a: 0.003, vib: 18, vibDepth: f * 0.12, wet: 0.12 }); }

  /* ---------- Звуки Baamboozle ---------- */
  var tickN = 0;
  var BZ = {
    click: function (t) { osc({ t: t, f: 1500, to: 1100, dur: 0.045, type: 'triangle', vol: 0.12, a: 0.001 }); },
    pop: function (t) { osc({ t: t, f: 260, to: 980, slideT: 0.06, dur: 0.12, type: 'sine', vol: 0.3, a: 0.002 }); },
    // плитка открылась — появляется вопрос
    open: function (t) {
      whoosh(t, 0.28, 500, 3200, 0.1);
      BZ.pop(t + 0.02);
      marimba(t + 0.14, mf(79), 0.26); marimba(t + 0.24, mf(84), 0.3);
    },
    // тиканье последних секунд: тик-так, на последних трёх — громче
    tick: function (t, sec) {
      var hi = (tickN++ % 2) === 0, urgent = sec != null && sec <= 3;
      wood(t, hi ? 1320 : 990, urgent ? 0.34 : 0.24);
      if (urgent) osc({ t: t, f: hi ? 660 : 495, dur: 0.09, type: 'triangle', vol: 0.1, a: 0.001 });
    },
    // время вышло — гудок
    timeup: function (t) {
      osc({ t: t, f: 138, dur: 0.8, type: 'square', vol: 0.13, a: 0.01, hold: 0.6, lp: 1700 });
      osc({ t: t, f: 146, dur: 0.8, type: 'square', vol: 0.13, a: 0.01, hold: 0.6, lp: 1700 });
      osc({ t: t, f: 277, dur: 0.8, type: 'sawtooth', vol: 0.05, a: 0.01, hold: 0.6, lp: 2200 });
    },
    // «Okay!» — верный ответ
    correct: function (t) {
      [84, 88, 91, 96].forEach(function (n, i) { bell(t + i * 0.075, mf(n), 0.2, 0.9); });
      sparkle(t + 0.25, 0.6, 0.05);
      applause(t + 0.32, 1.3, 0.55);
    },
    // «Oops!» — грустный тромбон
    wrong: function (t) {
      var ns = [55, 54, 53, 52], d = [0.3, 0.3, 0.3, 0.95], tt = t;
      ns.forEach(function (n, i) { trombone(tt, mf(n), d[i], i === 3); tt += d[i]; });
    },
    // печать «Верно/Неверно» шлёпается на карточку
    stamp: function (t) {
      osc({ t: t, f: 120, to: 48, dur: 0.2, type: 'sine', vol: 0.32, a: 0.002 });
      noise({ t: t, dur: 0.08, vol: 0.12, ft: 'lowpass', f: 900 });
    },
    // плитка с бонусом: дробь и нарастающий звон, пока карточка трясётся
    mystery: function (t) {
      roll(t, 0.9, 0.035, 0.2);
      osc({ t: t, f: 300, to: 1300, slideT: 0.9, dur: 0.95, type: 'triangle', vol: 0.05, a: 0.3, vib: 9, vibDepth: 18 });
    },
    // карточка перевернулась
    reveal: function (t) {
      crash(t, 0.14, 1.2);
      [84, 88, 91].forEach(function (n) { bell(t, mf(n), 0.1, 1.2); });
      noise({ t: t, dur: 0.35, vol: 0.1, ft: 'bandpass', f: 4000, to: 800, q: 0.8 });
      sparkle(t + 0.05, 0.7, 0.05);
    },
    turn: function (t) { osc({ t: t, f: 420, to: 840, slideT: 0.12, dur: 0.18, type: 'sine', vol: 0.1 }); marimba(t + 0.1, mf(76), 0.12); },
    join: function (t) { BZ.pop(t); bell(t + 0.06, mf(88), 0.08, 0.5); },
    vote: function (t) { osc({ t: t, f: 700, to: 1000, dur: 0.06, type: 'triangle', vol: 0.1, a: 0.002 }); },
    // счёт растёт / падает
    countUp: function (t) { for (var i = 0; i < 14; i++) osc({ t: t + i * 0.055, f: 620 + i * 60, dur: 0.05, type: 'square', vol: 0.05, a: 0.001, lp: 3000 }); bell(t + 0.8, mf(96), 0.1, 0.6); },
    countDown: function (t) { for (var i = 0; i < 14; i++) osc({ t: t + i * 0.055, f: 1300 - i * 55, dur: 0.05, type: 'square', vol: 0.05, a: 0.001, lp: 2500 }); osc({ t: t + 0.8, f: 220, to: 110, dur: 0.3, type: 'triangle', vol: 0.12 }); },
    good: function (t) { [79, 83, 86, 91].forEach(function (n, i) { bell(t + i * 0.07, mf(n), 0.15, 0.8); }); },
    // Мифический монстр: удар, «небесный хор» (аккорд с вибрато и эхом), колокола и сияние
    divine: function (t) {
      kick(t, 0.55); crash(t, 0.16, 3);
      osc({ t: t, f: 55, to: 41, dur: 1.6, type: 'sine', vol: 0.35, a: 0.005 });
      [50, 57, 62, 66, 69, 74, 78].forEach(function (n, i) { // ре мажор с нонами — «хор»
        [-7, 7].forEach(function (d) {
          osc({ t: t + 0.08 + i * 0.04, f: mf(n), dur: 3.6, type: 'sawtooth', det: d, vol: 0.022, a: 0.9, hold: 1.8, lp: 1400, lpTo: 2600, lpT: 2, vib: 5.2, vibDepth: mf(n) * 0.006, wet: 0.7 });
        });
        osc({ t: t + 0.08 + i * 0.04, f: mf(n + 12), dur: 3.4, type: 'sine', vol: 0.018, a: 1.1, hold: 1.6, vib: 4.6, vibDepth: mf(n) * 0.008, wet: 0.8 });
      });
      [86, 90, 93, 98, 102, 105, 110].forEach(function (n, i) { bell(t + 0.5 + i * 0.12, mf(n), 0.08, 1.6, { ratio: 2.01, index: 1.2 }); });
      bell(t + 1.5, mf(98), 0.14, 2.6, { ratio: 1.41, index: 2.5 });
      sparkle(t + 0.6, 2.4, 0.07);
    },
    bad: function (t) { trombone(t, mf(55), 0.3); trombone(t + 0.3, mf(54), 0.3); trombone(t + 0.6, mf(52), 0.7, true); },
    neutral: function (t) { marimba(t, mf(69), 0.18); marimba(t + 0.18, mf(69), 0.18); },
    bonus: function (t) { for (var i = 0; i < 8; i++) bell(t + i * 0.045, mf(79 + [0, 2, 4, 7, 9, 12, 14, 16][i]), 0.08, 0.4); },
    win: function (t) {
      var seq = [72, 72, 72, 76, 79, 76, 79, 84], tms = [0, 0.12, 0.24, 0.36, 0.6, 0.78, 0.9, 1.05];
      seq.forEach(function (n, i) { brass(t + tms[i], mf(n), i === 7 ? 1.2 : 0.2, 0.14); });
      [72, 76, 79].forEach(function (n) { brass(t + 1.05, mf(n), 1.2, 0.08); });
      kick(t + 1.05, 0.4); crash(t + 1.05, 0.2, 2.2);
      sparkle(t + 1.1, 1.2, 0.06);
      cheer(t + 0.9, 2.6);
      applause(t + 0.95, 3.6, 1);
    }
  };

  /* ---------- Свой звук у каждого бонуса ---------- */
  var PW = {
    // ⭐ Double points: звёздный перелив и два «дзынь» — ×2
    double: function (t) {
      [84, 86, 88, 91, 93, 96, 98, 100, 103, 108].forEach(function (n, i) { bell(t + i * 0.045, mf(n), 0.09, 0.6, { ratio: 2.01, index: 1.4 }); });
      [0.55, 0.82].forEach(function (d, i) { bell(t + d, mf(96 + i * 7), 0.2, 1.1, { ratio: 1.41, index: 3 }); });
      osc({ t: t + 0.55, f: mf(72), dur: 0.9, type: 'triangle', vol: 0.08, wet: 0.3 });
    },
    // 💰 Win 50 points: дождь монет и касса
    jackpot: function (t) {
      for (var i = 0; i < 12; i++) coin(t + i * 0.07 + Math.random() * 0.03, 0.035);
      noise({ t: t + 0.95, dur: 0.05, vol: 0.2, ft: 'highpass', f: 3000 });
      bell(t + 1, mf(96), 0.2, 1.2, { ratio: 1.41, index: 3 }); bell(t + 1, mf(100), 0.16, 1.2, { ratio: 1.41, index: 3 });
    },
    // 🎁 Win 5–25 points: шуршание обёртки и «та-да!»
    gift: function (t) {
      for (var i = 0; i < 7; i++) noise({ t: t + i * 0.06, dur: 0.06, vol: 0.09, ft: 'bandpass', f: 2500 + Math.random() * 2500, q: 1.5 });
      brass(t + 0.5, mf(72), 0.14, 0.12); brass(t + 0.64, mf(84), 0.8, 0.12); brass(t + 0.64, mf(76), 0.8, 0.07); brass(t + 0.64, mf(79), 0.8, 0.07);
      sparkle(t + 0.66, 0.6, 0.05);
    },
    // 🚀 Go to first place: гул двигателя и взлёт
    rocket: function (t) {
      noise({ t: t, dur: 1.3, vol: 0.4, ft: 'lowpass', f: 180, to: 2200, toT: 1.2, q: 1, a: 0.35, hold: 0.5 });
      osc({ t: t + 0.25, f: 120, to: 1500, slideT: 1, dur: 1.1, type: 'sawtooth', vol: 0.05, a: 0.3, lp: 1800 });
      sparkle(t + 1.1, 0.4, 0.05);
    },
    // 🧲 Take 5–25 points: гудящий магнит притягивает очки
    magnet: function (t) {
      osc({ t: t, f: 110, dur: 0.7, type: 'sawtooth', vol: 0.1, a: 0.08, hold: 0.4, lp: 700, vib: 12, vibDepth: 6 });
      osc({ t: t, f: 112, dur: 0.7, type: 'sawtooth', vol: 0.1, a: 0.08, hold: 0.4, lp: 700 });
      osc({ t: t + 0.55, f: 220, to: 1100, slideT: 0.25, dur: 0.3, type: 'sine', vol: 0.2 });
      for (var i = 0; i < 4; i++) coin(t + 0.85 + i * 0.09, 0.03);
    },
    // 🦈 Others lose 5–25: акула — всплеск, два «клац» и вода уходит вниз
    zap: function (t) {
      whoosh(t, 0.35, 600, 2400, 0.16);
      noise({ t: t + 0.05, dur: 0.5, vol: 0.12, ft: 'lowpass', f: 2600, to: 400, a: 0.01 });
      [0.32, 0.5].forEach(function (d) {
        osc({ t: t + d, f: 190, to: 70, slideT: 0.08, dur: 0.12, type: 'square', vol: 0.12, a: 0.001, lp: 1400 });
        noise({ t: t + d, dur: 0.06, vol: 0.2, ft: 'highpass', f: 1800 });
      });
      osc({ t: t + 0.62, f: 140, to: 45, slideT: 0.6, dur: 0.7, type: 'sawtooth', vol: 0.09, lp: 700, a: 0.02 });
      for (var i = 0; i < 5; i++) osc({ t: t + 0.7 + i * 0.07, f: 900 + i * 260, to: 1500 + i * 300, slideT: 0.05, dur: 0.06, type: 'sine', vol: 0.05, a: 0.002 });
    },
    // ⚖️ Swap points: качели — пружинки туда-сюда
    swap: function (t) { [0, 1, 0, 1].forEach(function (k, i) { boing(t + i * 0.2, k ? 660 : 440, 0.2); }); },
    // 💖 Other team wins 5–25: арфа и тёплый аккорд
    heart: function (t) {
      [72, 76, 79, 84, 88, 91, 96].forEach(function (n, i) { osc({ t: t + i * 0.06, f: mf(n), dur: 0.9, type: 'triangle', vol: 0.09, a: 0.003, wet: 0.35 }); });
      [65, 69, 72].forEach(function (n) { osc({ t: t + 0.45, f: mf(n), dur: 1.2, type: 'sine', vol: 0.06, a: 0.2, hold: 0.4, wet: 0.4 }); });
    },
    // 👻 Give 5–25 points: привидение «у-у-у»
    ghost: function (t) {
      var v = ctx.createOscillator(), g = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain();
      v.type = 'sine'; v.frequency.setValueAtTime(480, t); v.frequency.linearRampToValueAtTime(820, t + 0.55); v.frequency.linearRampToValueAtTime(430, t + 1.4);
      l.frequency.setValueAtTime(6, t); lg.gain.setValueAtTime(14, t); l.connect(lg); lg.connect(v.frequency);
      env(g, t, 0.2, 0.16, 0.9, 1.5);
      v.connect(g); route(g, { wet: 0.5 });
      v.start(t); l.start(t); v.stop(t + 1.55); l.stop(t + 1.55);
    },
    // 🪤 No points: щелчок мышеловки
    trap: function (t) {
      noise({ t: t, dur: 0.03, vol: 0.35, ft: 'highpass', f: 2000 });
      osc({ t: t, f: 1800, to: 900, dur: 0.04, type: 'square', vol: 0.08, a: 0.001 });
      osc({ t: t + 0.12, f: 600, to: 140, dur: 0.3, type: 'sine', vol: 0.26 });
      osc({ t: t + 0.5, f: 220, to: 150, dur: 0.45, type: 'triangle', vol: 0.14 });
    },
    // 💥 Lose 50 points: взрыв
    boom: function (t) {
      noise({ t: t, dur: 1.6, vol: 0.55, ft: 'lowpass', f: 3500, to: 90, toT: 1.4, q: 0.8, a: 0.004, wet: 0.3 });
      osc({ t: t, f: 95, to: 28, slideT: 1, dur: 1.2, type: 'sine', vol: 0.5, a: 0.004 });
      for (var i = 0; i < 6; i++) noise({ t: t + 0.15 + Math.random() * 0.8, dur: 0.03, vol: 0.12, ft: 'highpass', f: 1800 });
    },
    // 🐊 Lose 5–25 points: крокодил щёлкает зубами
    croc: function (t) {
      [0, 0.26].forEach(function (d) {
        noise({ t: t + d, dur: 0.05, vol: 0.25, ft: 'bandpass', f: 1100, q: 2 });
        osc({ t: t + d, f: 320, to: 110, dur: 0.12, type: 'square', vol: 0.12, a: 0.001, lp: 1200 });
      });
      osc({ t: t + 0.6, f: 240, to: 80, dur: 0.3, type: 'sine', vol: 0.25 });
    },
    // 🍌 Go to last place: подскользнулись
    banana: function (t) {
      osc({ t: t, f: 1500, to: 280, slideT: 0.6, dur: 0.65, type: 'sine', vol: 0.18, a: 0.01, vib: 9, vibDepth: 20 });
      osc({ t: t + 0.7, f: 160, to: 55, dur: 0.25, type: 'sine', vol: 0.4, a: 0.002 });
      noise({ t: t + 0.7, dur: 0.12, vol: 0.14, ft: 'lowpass', f: 700 });
      wood(t + 0.95, 700, 0.22);
    },
    // 🧽 Reset your score: стираем губкой
    eraser: function (t) {
      for (var i = 0; i < 6; i++) noise({ t: t + i * 0.11, dur: 0.09, vol: 0.3, ft: 'bandpass', f: i % 2 ? 1700 : 2300, q: 1.2, a: 0.02 });
      noise({ t: t + 0.75, dur: 0.4, vol: 0.25, ft: 'lowpass', f: 1500, to: 200, a: 0.02 });
    },
    // 🦠 Reset all scores: «больной» вибрирующий звук
    virus: function (t) {
      osc({ t: t, f: 320, to: 140, slideT: 1, dur: 1.1, type: 'square', vol: 0.09, a: 0.02, lp: 1100, vib: 8, vibDepth: 35, wet: 0.2 });
      for (var i = 0; i < 5; i++) osc({ t: t + 0.15 + i * 0.16, f: 180 + Math.random() * 120, to: 500, slideT: 0.06, dur: 0.08, type: 'sine', vol: 0.12 });
    }
  };

  /* ---------- Звуки Kahoot ---------- */
  var KH = {
    join: function (t) {
      osc({ t: t, f: 380, to: 1250, slideT: 0.07, dur: 0.13, type: 'sine', vol: 0.45, a: 0.002 });
      osc({ t: t + 0.02, f: 760, to: 2500, slideT: 0.07, dur: 0.08, type: 'sine', vol: 0.06, a: 0.002 });
    },
    // «Приготовьтесь»: нарастающий шум и отсчёт 3-2-1
    kget: function (t) {
      noise({ t: t, dur: 2.85, vol: 0.13, ft: 'bandpass', f: 300, to: 5200, toT: 2.8, q: 1.2, a: 2.4 });
      osc({ t: t, f: 220, to: 880, slideT: 2.8, dur: 2.85, type: 'triangle', vol: 0.05, a: 2.2 });
      [0, 1, 2].forEach(function (s) { wood(t + s, 1500, 0.2); });
    },
    // показались ответы — удар, дальше играет музыка вопроса
    kq: function (t) {
      kick(t, 0.55); crash(t, 0.16, 1.4);
      [57, 64, 69, 72].forEach(function (n) { brass(t, mf(n), 0.35, 0.06); });
    },
    // кто-то ответил: «пум», чем больше ответов, тем выше
    kanswer: function (t, k) {
      var f = 420 + 700 * Math.max(0, Math.min(1, k || 0));
      osc({ t: t, f: f * 0.7, to: f, slideT: 0.04, dur: 0.1, type: 'sine', vol: 0.3, a: 0.002 });
    },
    tick: function (t) { osc({ t: t, f: 1800, dur: 0.04, type: 'square', vol: 0.05, a: 0.001, lp: 4000 }); wood(t, 1250, 0.16); },
    // время вышло — гонг
    kres: function (t) {
      [1, 2.01, 2.76, 4.07, 5.41].forEach(function (p, i) {
        osc({ t: t, f: 98 * p, dur: 3 - i * 0.45, type: 'sine', vol: [0.3, 0.14, 0.12, 0.06, 0.04][i], a: 0.006, wet: 0.35 });
      });
      noise({ t: t, dur: 0.6, vol: 0.1, ft: 'bandpass', f: 600, to: 200, q: 0.8, a: 0.005 });
      bell(t + 0.35, mf(91), 0.1, 1, { ratio: 1.41, index: 2.5 });
    },
    // таблица лидеров: взмах и барабаны
    kboard: function (t) {
      whoosh(t, 0.45, 500, 4200, 0.12);
      tom(t + 0.25, 200, 0.28); tom(t + 0.36, 160, 0.28); tom(t + 0.47, 120, 0.32);
      [72, 76, 79, 84].forEach(function (n, i) { marimba(t + 0.6 + i * 0.07, mf(n), 0.16); });
    },
    // пьедестал: дробь → 3-е место → дробь → 2-е → длинная дробь → 1-е и фанфары; sc — когда открывается каждое место (с)
    kend: function (t, sc) {
      if (!sc || typeof sc !== 'object' || !(sc.p1 > 0)) sc = { p3: 2.3, p2: 4.5, p1: 7.6 };
      var prev = 0;
      [['p3', 67, 72], ['p2', 71, 74]].forEach(function (x) {
        var w0 = sc[x[0]];
        if (w0 == null) return;
        roll(t + prev, Math.max(0.4, w0 - prev), 0.03, 0.2);
        crash(t + w0, 0.2, 1.6); kick(t + w0, 0.5); brass(t + w0, mf(x[1]), 0.5, 0.12); brass(t + w0, mf(x[2]), 0.5, 0.1);
        prev = w0 + 0.6;
      });
      roll(t + prev, Math.max(0.6, sc.p1 - prev), 0.04, 0.28);
      var w = t + sc.p1;
      crash(w, 0.28, 2.4); kick(w, 0.6);
      var seq = [72, 76, 79, 84, 79, 84], tms = [0, 0.12, 0.24, 0.36, 0.62, 0.78];
      seq.forEach(function (n, i) { brass(w + tms[i], mf(n), i === 5 ? 1.3 : 0.22, 0.14); });
      [72, 76, 79].forEach(function (n) { brass(w + 0.78, mf(n), 1.3, 0.08); });
      sparkle(w + 0.2, 1.4, 0.06);
      cheer(w + 0.1, 2.8); applause(w + 0.15, 3.4, 1);
    },
    // телефон: верно — звонкое «дзынь-дзынь», неверно — «бзз-бзз»
    correct: function (t) {
      [88, 92, 95, 100].forEach(function (n, i) { osc({ t: t + i * 0.08, f: mf(n), dur: 0.35, type: 'square', vol: 0.06, a: 0.002, lp: 4200, wet: 0.2 }); bell(t + i * 0.08, mf(n), 0.08, 0.5); });
      sparkle(t + 0.3, 0.4, 0.04);
    },
    wrong: function (t) {
      [0, 0.22].forEach(function (d) {
        osc({ t: t + d, f: 150, dur: 0.18, type: 'sawtooth', vol: 0.14, a: 0.004, hold: 0.1, lp: 1200 });
        osc({ t: t + d, f: 146, dur: 0.18, type: 'sawtooth', vol: 0.14, a: 0.004, hold: 0.1, lp: 1200 });
      });
    },
    // телефон: ответ отправлен
    ksent: function (t) { whoosh(t, 0.25, 600, 3600, 0.1); osc({ t: t + 0.05, f: 500, to: 900, dur: 0.12, type: 'sine', vol: 0.12 }); }
  };

  // Собственный зимний набор. Время всплеска совпадает с касанием воды.
  function motif(t, notes, beat, level) {
    notes.forEach(function (n, i) {
      marimba(t + i * beat, mf(n), level, { dur: .3 });
      bell(t + i * beat + .012, mf(n+12), level * .3, .36, { index:.7 });
    });
  }
  function drops(t, count) {
    noise({ t:t, f:1700, to:520, q:.6, vol:.11, dur:.29 });
    for (var i=0;i<count;i++) {
      var f=390+((i*173)%550);
      osc({t:t+i*.044, f:f, to:f*1.9, dur:.115, type:'sine', vol:.075, wet:.16});
    }
  }
  var BK = {
    join: function(t) { motif(t,[67,74],.075,.115); },
    open: function(t) { motif(t,[62,69,73,76,81],.095,.13); },
    click: function(t) { wood(t,1050,.14); },
    correct: function(t) { motif(t,[74,78,81],.068,.13); },
    wrong: function(t) { pluck(t,294,.105); pluck(t+.14,220,.095,{dur:.35}); },
    castLine: function(t) {
      whoosh(t,.45,440,4200,.085);
      for (var i=0;i<6;i++) wood(t+i*.047,1200+i*125,.04);
      drops(t+.70,5);
      bell(t+1.41,988,.072,.25);
    },
    splash: function(t) { drops(t,4); motif(t+.11,[71,76,83],.09,.1); },
    bigCatch: function(t) { drops(t,6); motif(t+.08,[62,69,74,78,81,86],.087,.13); sparkle(t+.45,.38,.025); },
    liftLid: function(t) { wood(t,420,.18); wood(t+.055,840,.1); whoosh(t,.23,340,1800,.09); },
    scanServer: function(t) { [61,68,73,80].forEach(function(n,i){pluck(t+i*.038,mf(n),.055,{dur:.1,cut:3700});}); },
    unlocked: function(t) { motif(t+.11,[69,73,76,85],.07,.115); bell(t+.43,1109,.065,.52); },
    coins: function(t) { [88,93,95,100,102].forEach(function(n,i){bell(t+.09+i*.068,mf(n),.08,.47,{ratio:2.05});}); },
    neutral: function(t) { marimba(t,330,.13); marimba(t+.12,294,.08); },
    bad: function(t) { whoosh(t,.3,2000,300,.09); BK.wrong(t+.04); },
    good: function(t) { motif(t,[69,73,76,81],.07,.115); },
    bonus: function(t) { motif(t,[71,78,83],.08,.13); },
    tick: function(t) { wood(t,1200,.16); bell(t,880,.04,.18); },
    win: function(t) { motif(t,[62,66,69,74,78,81,86],.12,.15); sparkle(t+.78,.56,.04); },
    divine: function(t) { BK.bigCatch(t); [62,66,69,73,78].forEach(function(n,i){bell(t+.68+i*.06,mf(n),.09,1.65);}); }
  };
  PW.star = function(t) { motif(t,[72,79,84,91],.12,.14); };
  PW.parcel = function(t) { BK.liftLid(t); motif(t+.2,[67,76,79],.1,.14); };

  // Восемь тактов, у каждого режима свои темп, тембр и мелодия.
  function winterTrack(game, bpm, roots, melody) {
    return {bpm:bpm, wet:.16, bar:function(i,t,beat,d) {
      var b=i%8, r=roots[b], dly={dest:d};
      var electronic=game==='hack', lake=game==='fish';
      bass(t,mf(r),beat*(lake?1.85:.85),.14,dly);
      bass(t+2*beat,mf(r+7),beat*.84,.085,dly);
      if (!lake) {
        kick(t,.135,d); kick(t+beat*2,.1,d);
        [2,6,10,14].forEach(function(k){hat(at(t,beat,k),.029,false,d);});
      }
      [0,3,6,10,12,14].forEach(function(k,j) {
        if ((b%4===3 && j>3) || (lake && (j===1 || j===4))) return;
        var z=at(t,beat,k), f=mf(r+12+melody[(j+b*2)%melody.length]);
        if(electronic) pluck(z,f,.07,{dur:.24,cut:2150,dest:d});
        else marimba(z,f,.09,{dur:lake?.73:.39,dest:d});
        if(j===0 || (j===3 && b%2)) bell(z,f*2,.037,.74,{index:.55,dest:d});
      });
    }};
  }


  // Упряжка. Заготавливаем короткие монофонические сэмплы один раз.
  const santaRate=24000;
  function santaVoice(){
    const rate=santaRate,tau=2*Math.PI,buf=new Float32Array(rate*1.48);
    // Три выдоха, разные высота и длина. Фильтры имитируют округление гласного «о».
    for(const [at,len,pitch,drop,strength] of [[0,.386,118,32,1],[.352,.355,126,37,.92],[.68,.645,109,38,1.05]]){
      let phase=0,prev=0,air=0,jitter=0;
      const bands=[[610,375,100,1],[1110,770,120,.57],[2450,2300,180,.19],[3370,3220,240,.11]];
      let peak=.0001,base=Math.round(at*rate),n=Math.floor(len*rate);
      const source=new Float32Array(n);
      for(let i=0;i<n;i++){
        const t=i/rate,u=t/len;
        const r=Math.random()*2-1;
        air=.82*air+.18*r;
        phase+=(pitch+50*Math.sin(Math.min(1,u*1.45)*Math.PI)-drop*u+3.7*Math.sin(t*35)+jitter)/rate;
        if(phase>=1){phase--;jitter=5*(Math.random()-.5)}
        const pulse=phase<.41 ? .5-.5*Math.cos(Math.PI*phase/.41) : phase<.63 ? Math.cos((phase-.41)*Math.PI/.44) : 0;
        const onset=Math.min(1,Math.max(0,(t-.071)/.048));
        const breath=.095+2.18*(1-onset);
        source[i]=((pulse-prev)*rate/150*onset+(r-air)*breath*3.3+air*breath*5.6)*Math.min(1,t/.04);
        prev=pulse;
      }
      for(const [start,end,bw,gain] of bands){
        const loss=Math.exp(-Math.PI*bw/rate);
        let x=0,y=0,a=0;
        for(let i=0;i<n;i++){
          if(i%48===0){
            const u=i/n,f=start+(end-start)*Math.pow(u,.7)+43*Math.sin(2*Math.PI*(u-.13));
            a=2*loss*Math.cos(tau*f/rate);
          }
          const z=a*x-loss*loss*y+source[i];
          buf[base+i]+=gain*(z-y)*(1-loss)*(start>2000&&i<rate*.085?1.4:1);
          y=x;x=z;
        }
      }
      for(let i=0;i<n;i++){
        const u=i/n;
        buf[base+i]*=Math.min(1,i/(rate*.025))*Math.pow(Math.min(1,(1-u)/.66),1.45);
        peak=Math.max(peak,Math.abs(buf[base+i]));
      }
      for(let i=0;i<n;i++)buf[base+i]=strength*Math.tanh(buf[base+i]*1.32/peak);
    }
    return buf;
  }

  function sleighBells(){
    const rate=santaRate,buf=new Float32Array(rate*.62);
    // Несколько металлических обертонов и тихий повторный удар язычка.
    for(const [at,f,vol] of [[0,1440,.52],[.016,1920,.55],[.039,1630,.55],[.081,2250,.38],[.147,1770,.54],[.17,2540,.3]]){
      let last=0;
      for(let i=0;i<rate*.04;i++){
        const r=Math.random()-.5;
        buf[Math.round(at*rate)+i]+=vol*.44*(r-last)*Math.exp(-i/(rate*.014));
        last=r;
      }
      for(const [ratio,level,decay] of [[1,.6,.108],[1.52,.46,.074],[2.13,.24,.049],[2.91,.14,.043]]){
        const w=2*Math.PI*ratio*f/rate,base=Math.round(at*rate);
        const fade=Math.exp(-1/(rate*decay)),a=2*fade*Math.cos(w),b=fade*fade;
        let x=0,y=-Math.sin(w)/fade;
        for(let i=0;i<buf.length-base;i++){
          buf[base+i]+=vol*level*x*Math.min(1,i/(rate*.001));
          const next=a*x-b*y;y=x;x=next;
        }
      }
    }
    return buf;
  }

  let voiceSample,bellSample,flyby;
  function santaSample(make){
    const wave=make(),b=ctx.createBuffer(1,wave.length,santaRate);
    b.getChannelData(0).set(wave);
    return b;
  }
  function endFlightSound(){
    if(!flyby)return;
    const t=ctx.currentTime,g=flyby.level.gain;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(0,t,.012);
    for(const src of flyby.playing)src.stop(t+.065);
    flyby=null;
  }
  function flySound(sample,volume,rate){
    const src=ctx.createBufferSource(),amp=ctx.createGain(),group=flyby;
    src.buffer=sample;src.playbackRate.value=rate;amp.gain.value=volume;
    src.connect(amp);amp.connect(group.level);
    group.playing.add(src);
    src.onended=()=>{group.playing.delete(src);src.disconnect();amp.disconnect()};
    src.start();
  }
  // Управление по кадрам полёта: нет таймеров, которые могут доиграть поверх вопроса.
  FX.sleigh=function(f,age,position){
    if(!f||muted||!ctx||ctx.state!=='running'||document.hidden){
      endFlightSound();return;
    }
    const t=ctx.currentTime,p=age/f.duration;
    if(flyby&&flyby.flight!==f)endFlightSound();
    if(!flyby){
      const level=ctx.createGain(),pan=ctx.createStereoPanner?.(),send=ctx.createGain();
      level.gain.value=0;
      if(pan)level.connect(pan);
      (pan||level).connect(bus.sfx);
      send.gain.value=.17;level.connect(send);send.connect(bus.verb);
      flyby={flight:f,level,pan,playing:new Set(),next:age,beat:0};
    }
    const group=flyby,near=Math.sin(Math.PI*p);
    group.level.gain.setTargetAtTime(near*near,t,.045);
    if(group.pan)group.pan.pan.setTargetAtTime(Math.max(-.85,Math.min(.85,position)),t,.055);
    if(!bellSample)bellSample=santaSample(sleighBells);
    if(!voiceSample&&p>.16)voiceSample=santaSample(santaVoice);
    if(!f.laughAt&&p>=.46&&p<=.68&&f.duration-age>1.55){
      f.laughAt=age;
      flySound(voiceSample,.255,.97+.065*Math.random());
    }
    if(age>=group.next&&p<.97){
      const strong=group.beat++%2===0;
      const soft=f.laughAt&&age-f.laughAt<1.35;
      const rate=(strong?1:1.12)+.055*(.5-p)+.07*(Math.random()-.5);
      flySound(bellSample,(strong ? .049 : .031)*(soft ? .64 : 1),rate);
      group.next=age+.357+(Math.random()-.5)*.036;
    }
  };
  if(root.document)root.document.addEventListener('visibilitychange',()=>{if(document.hidden)endFlightSound()});

  FX.play = function (name, arg) {
    if (muted || !ctx || ctx.state === 'closed') return;
    var fn = (pack === 'bk' && BK[name]) || (pack === 'kh' && KH[name]) || BZ[name] || (name.indexOf('pw_') === 0 && PW[name.slice(3)]);
    if (!fn) return;
    try { if (ctx.state === 'suspended') ctx.resume(); fn(ctx.currentTime + 0.02, arg); } catch (e) { }
    FX._busy = Date.now() + 1800; // античит: в это время голос у телефона не считается
  };
  FX.has = function (name) { return !!(BK[name] || KH[name] || BZ[name] || (name.indexOf('pw_') === 0 && PW[name.slice(3)])); };

  /* ---------- Музыка ----------
     Дорожка — функция, которая расставляет ноты одного такта. Такты планируются чуть заранее по часам звуковой карты,
     поэтому музыка не сбивается, даже если страница занята. Свёрнутая вкладка — музыка на паузе. */
  function at(t, spb, step) { return t + step * spb / 4; }
  var LOBBY_MEL = [
    [[0, 76, 2], [2, 79, 2], [4, 84, 3], [7, 83, 1], [8, 79, 2], [10, 76, 2], [12, 79, 2], [14, 81, 2]],
    [[0, 79, 3], [3, 74, 1], [4, 79, 2], [6, 83, 2], [8, 81, 2], [10, 79, 2], [12, 74, 4]],
    [[0, 84, 2], [2, 83, 2], [4, 81, 2], [6, 76, 2], [8, 81, 2], [10, 84, 2], [12, 88, 2], [14, 86, 2]],
    [[0, 84, 3], [3, 81, 3], [6, 77, 2], [8, 79, 2], [10, 81, 2], [12, 79, 4]],
    [[0, 76, 2], [2, 79, 2], [4, 84, 2], [6, 88, 2], [8, 86, 2], [10, 84, 2], [12, 79, 2], [14, 81, 2]],
    [[0, 83, 2], [2, 86, 2], [4, 91, 3], [7, 86, 1], [8, 83, 2], [10, 81, 2], [12, 79, 4]],
    [[0, 81, 2], [2, 84, 2], [4, 88, 2], [6, 86, 2], [8, 84, 2], [10, 83, 2], [12, 81, 2], [14, 79, 2]],
    [[0, 77, 2], [2, 81, 2], [4, 84, 2], [6, 81, 2], [8, 79, 2], [10, 83, 2], [12, 86, 2], [14, 91, 2]]
  ];
  var LOBBY_ROOT = [48, 43, 45, 41, 48, 43, 45, 41];
  var LOBBY_CH = { 48: [60, 64, 67], 43: [59, 62, 67], 45: [60, 64, 69], 41: [60, 65, 69] };
  var TRACKS = {
    winter_fish: winterTrack('fish',88,[38,43,38,45,47,43,40,45],[12,7,16,19,14,7,12,19]),
    winter_hack: winterTrack('hack',118,[45,41,48,43,45,41,43,40],[12,7,15,19,12,7,10,19]),
    winter_gold: winterTrack('gold',106,[43,38,40,36,43,45,38,43],[16,19,12,7,14,19,12,7]),
    // лобби: весёлый танцевальный ритм, до мажор, 120 ударов в минуту
    lobby: {
      bpm: 120, wet: 0.16,
      bar: function (i, t, spb, d) {
        var b = i % 8, spl = spb / 4;
        [0, 8, 10].forEach(function (s) { kick(at(t, spb, s), 0.32, d); });
        [4, 12].forEach(function (s) { clap(at(t, spb, s), 0.16, d); });
        for (var s = 0; s < 16; s++) hat(at(t, spb, s), s % 2 ? 0.025 : (s % 4 === 2 ? 0.07 : 0.04), s === 14 && b % 2 === 1, d);
        var r = LOBBY_ROOT[b];
        [[0, 0, 2], [3, 12, 1], [6, 0, 2], [8, 7, 2], [10, 12, 1], [11, 0, 1], [14, 7, 2]].forEach(function (x) {
          var rr = b === 7 && x[0] >= 8 ? 43 : r;
          bass(at(t, spb, x[0]), mf(rr + x[1]), x[2] * spl * 0.9, 0.28, { dest: d });
        });
        [2, 6, 10, 14].forEach(function (s) {
          var ch = LOBBY_CH[b === 7 && s >= 8 ? 43 : r];
          ch.forEach(function (n) { pluck(at(t, spb, s), mf(n), 0.035, { dur: 0.12, cut: 2200, dest: d }); });
        });
        LOBBY_MEL[b].forEach(function (x) { marimba(at(t, spb, x[0]), mf(x[1]), 0.25, { dur: Math.max(0.25, x[2] * spl * 1.6), dest: d, wet: 0 }); });
        if (b % 2 === 0) bell(t, mf(LOBBY_MEL[b][0][1] + 12), 0.05, 0.8, { dest: d, wet: 0 });
        if (b === 7) [12, 13, 14, 15].forEach(function (s, k) { tom(at(t, spb, s), 220 - k * 30, 0.2, d); });
      }
    },
    // вопрос: быстрый тревожный ритм с тиканьем, ля минор, 140 ударов в минуту
    think: {
      bpm: 140, wet: 0.1,
      bar: function (i, t, spb, d) {
        var b = i % 4, spl = spb / 4;
        var R = [45, 41, 48, 40][b];
        var CH = [[69, 72, 76, 81], [65, 69, 72, 77], [64, 67, 72, 76], [64, 68, 71, 76]][b];
        [0, 4, 8, 12].forEach(function (s) { kick(at(t, spb, s), 0.3, d); });
        [4, 12].forEach(function (s) { clap(at(t, spb, s), 0.09, d); });
        for (var s = 0; s < 16; s++) {
          hat(at(t, spb, s), s % 2 ? 0.07 : 0.03, false, d);
          var idx = [0, 1, 2, 3, 2, 1, 2, 3][s % 8];
          pluck(at(t, spb, s), mf(CH[idx] + (s >= 8 && b % 2 ? 12 : 0)), 0.045, { dur: 0.1, cut: 3200, dest: d });
        }
        for (var e = 0; e < 8; e++) bass(at(t, spb, e * 2), mf(R + (e % 2 ? 12 : 0)), spl * 1.5, 0.3, { dest: d });
        [0, 4, 8, 12].forEach(function (s2, k) { wood(at(t, spb, s2), k % 2 ? 990 : 1320, 0.05, d); });
        if (b === 3) [12, 14].forEach(function (s3) { snare(at(t, spb, s3), 0.1, d); });
      }
    },
    // пьедестал: праздничные фанфары, до мажор, 124 удара в минуту
    podium: {
      bpm: 124, wet: 0.2,
      bar: function (i, t, spb, d) {
        var b = i % 4, spl = spb / 4;
        var R = [48, 41, 43, 48][b];
        var CH = [[72, 76, 79], [72, 77, 81], [71, 74, 79], [72, 76, 79]][b];
        var MEL = [
          [[0, 84, 2], [3, 88, 2], [6, 91, 4], [12, 88, 2], [14, 91, 2]],
          [[0, 89, 2], [3, 88, 2], [6, 86, 4], [12, 84, 4]],
          [[0, 86, 2], [3, 88, 2], [6, 89, 2], [8, 91, 4], [12, 93, 4]],
          [[0, 96, 6], [8, 91, 2], [10, 88, 2], [12, 84, 4]]
        ][b];
        [0, 4, 8, 12].forEach(function (s) { kick(at(t, spb, s), 0.4, d); });
        [4, 12].forEach(function (s) { clap(at(t, spb, s), 0.14, d); });
        for (var s = 0; s < 16; s += 2) hat(at(t, spb, s), s % 4 ? 0.07 : 0.03, s % 4 === 2, d);
        for (var e = 0; e < 8; e++) bass(at(t, spb, e * 2), mf(R + (e % 2 ? 12 : 0)), spl * 1.6, 0.28, { dest: d });
        [0, 3, 6, 10, 12].forEach(function (s) { CH.forEach(function (n) { brass(at(t, spb, s), mf(n), spl * 1.6, 0.035, { dest: d, wet: 0 }); }); });
        MEL.forEach(function (x) { bell(at(t, spb, x[0]), mf(x[1]), 0.08, Math.max(0.4, x[2] * spl * 2), { dest: d, wet: 0, ratio: 2.01, index: 1.5 }); });
        if (b === 3) crash(t, 0.1, 1.5, d);
      }
    }
  };
  var M = { want: null, cur: null };
  /* FX.music('lobby' | 'think' | 'podium' | null) — включить дорожку (повторяется по кругу) или выключить музыку */
  FX.music = function (name) {
    name = name && TRACKS[name] ? name : null;
    if (M.want === name) return;
    M.want = name;
    syncMusic();
  };
  FX.musicName = function () { return M.cur ? M.cur.name : null; };
  function syncMusic() {
    if (!ctx || !bus) return;
    var hidden = root.document && root.document.visibilityState === 'hidden';
    var should = muted || !musicOn || hidden || ctx.state !== 'running' ? null : M.want;
    if (M.cur && M.cur.name === should) return;
    if (M.cur) stopTrack(M.cur);
    M.cur = should ? startTrack(should) : null;
  }
  function startTrack(name) {
    var tr = TRACKS[name], g = ctx.createGain(), w = ctx.createGain(), t0 = ctx.currentTime;
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(1, t0 + 0.3);
    g.connect(bus.mus);
    w.gain.value = tr.wet || 0; g.connect(w); w.connect(bus.verb);
    var st = { name: name, g: g, w: w, bar: 0, next: t0 + 0.1, spb: 60 / tr.bpm };
    function pump() {
      try {
        while (st.next < ctx.currentTime + 0.7) { tr.bar(st.bar, st.next, st.spb, g); st.next += 4 * st.spb; st.bar++; }
      } catch (e) { }
    }
    pump();
    st.timer = setInterval(pump, 150);
    return st;
  }
  function stopTrack(st) {
    clearInterval(st.timer);
    var t = ctx.currentTime;
    st.g.gain.cancelScheduledValues(t);
    st.g.gain.setValueAtTime(Math.max(0.0001, st.g.gain.value), t);
    st.g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    setTimeout(function () { try { st.g.disconnect(); st.w.disconnect(); } catch (e) { } }, Math.max(500, (st.next - t + 0.6) * 1000));
  }
  if (root.document) root.document.addEventListener('visibilitychange', function () { syncMusic(); });

  /* Для автотестов: отрисовать звук или такт музыки без динамиков и вернуть уровни (пик, громкость, длительность звука) */
  FX._render = function (name, sec, opts) {
    var OAC = root.OfflineAudioContext || root.webkitOfflineAudioContext;
    var oc = new OAC(2, Math.ceil(44100 * sec), 44100);
    var keep = [ctx, bus, pack, muted];
    ctx = oc; bus = graph(oc); muted = false; bus.out.gain.value = MASTER;
    FX.setPack(opts && opts.pack);
    try {
      if (TRACKS[name]) {
        var g = oc.createGain(); g.connect(bus.mus);
        var tr = TRACKS[name], spb = 60 / tr.bpm;
        for (var i = 0, t = 0.05; t < sec; i++, t += 4 * spb) tr.bar(i, t, spb, g);
      } else {
        var fn = (pack === 'bk' && BK[name]) || (pack === 'kh' && KH[name]) || BZ[name] || (name.indexOf('pw_') === 0 && PW[name.slice(3)]);
        fn(0.02, opts && opts.arg);
      }
    } finally { ctx = keep[0]; bus = keep[1]; pack = keep[2]; muted = keep[3]; }
    return oc.startRendering().then(function (buf) {
      var peak = 0, sum = 0, n = 0, last = 0, bad = 0;
      for (var ch = 0; ch < buf.numberOfChannels; ch++) {
        var d = buf.getChannelData(ch);
        for (var j = 0; j < d.length; j++) {
          var x = d[j];
          if (x !== x) { bad++; continue; }
          var a = Math.abs(x);
          if (a > peak) peak = a;
          sum += x * x; n++;
          if (a > 0.003 && j > last) last = j;
        }
      }
      var res = { peak: peak, rms: Math.sqrt(sum / n), len: last / 44100, nan: bad };
      if (opts && opts.raw) res.data = Array.prototype.slice.call(buf.getChannelData(0));
      return res;
    });
  };
  FX._names = function () { return { bz: Object.keys(BZ), kh: Object.keys(KH), pw: Object.keys(PW), music: Object.keys(TRACKS) }; };

  /* ---------- Конфетти и разлетающиеся картинки ---------- */
  var canvas = null, cctx = null, parts = [], raf = 0, imgs = {};
  var COLORS = ['#FFD23F', '#FF3D68', '#2FB8FF', '#8BE04E', '#7B61FF', '#FF8A00', '#ffffff'];
  function reduced() {
    return root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  function ensureCanvas() {
    if (canvas) return;
    canvas = document.createElement('canvas');
    canvas.className = 'confetti';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);
    cctx = canvas.getContext('2d');
    function size() { var d = cdpr(); canvas.width = root.innerWidth * d; canvas.height = root.innerHeight * d; }
    size();
    root.addEventListener('resize', size);
  }
  function cdpr() { return Math.min(root.devicePixelRatio || 1, root.innerWidth < 760 ? 1 : 1.5); } // конфетти не нужна «ретина»: на телефоне в 4–9 раз меньше пикселей
  function loop() {
    var dpr = cdpr();
    cctx.clearRect(0, 0, canvas.width, canvas.height);
    parts = parts.filter(function (p) { return p.y < root.innerHeight + 80 && p.life > 0; });
    parts.forEach(function (p) {
      p.vy += p.g; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.rot += p.vr; p.life--;
      cctx.save();
      cctx.translate(p.x * dpr, p.y * dpr);
      cctx.rotate(p.rot);
      if (p.img) {
        if (p.life < 30) cctx.globalAlpha = p.life / 30;
        var s = p.w * dpr;
        if (p.img.complete && p.img.naturalWidth) cctx.drawImage(p.img, -s / 2, -s / 2, s, s);
      } else {
        cctx.fillStyle = p.c;
        cctx.fillRect(-p.w * dpr / 2, -p.h * dpr / 2, p.w * dpr, p.h * dpr * Math.abs(Math.cos(p.rot * 2)));
      }
      cctx.restore();
    });
    if (parts.length) raf = root.requestAnimationFrame(loop);
    else { raf = 0; cctx.clearRect(0, 0, canvas.width, canvas.height); }
  }
  /* Убрать конфетти сразу (например, при переходе в админ-панель) */
  FX.clearConfetti = function () { parts = []; if (cctx && canvas) cctx.clearRect(0, 0, canvas.width, canvas.height); };
  FX.confetti = function (opts) {
    if (reduced()) return;
    opts = opts || {};
    ensureCanvas();
    var n = opts.count || 120;
    if (root.innerWidth < 760) n = Math.round(n * 0.5); // телефоны: половина конфетти
    var x = opts.x != null ? opts.x : root.innerWidth / 2;
    var y = opts.y != null ? opts.y : root.innerHeight / 3;
    var colors = opts.colors || COLORS;
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, sp = (opts.power || 9) * (0.4 + Math.random());
      parts.push({
        x: opts.rain ? Math.random() * root.innerWidth : x,
        y: opts.rain ? -20 - Math.random() * root.innerHeight * 0.5 : y,
        vx: opts.rain ? (Math.random() - 0.5) * 2 : Math.cos(a) * sp,
        vy: opts.rain ? Math.random() * 2 : Math.sin(a) * sp - 6,
        w: 6 + Math.random() * 7, h: 8 + Math.random() * 8, g: 0.25,
        rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3,
        c: colors[Math.floor(Math.random() * colors.length)], life: 400
      });
    }
    if (!raf) raf = root.requestAnimationFrame(loop);
  };
  /* Картинки разлетаются из точки (звёздочки, монетки, сердечки) или сыплются сверху (rain) */
  FX.burst = function (src, opts) {
    if (reduced() || !src) return;
    opts = opts || {};
    ensureCanvas();
    var im = imgs[src];
    if (!im) { im = imgs[src] = new Image(); im.src = src; }
    var n = opts.count || 16, x = opts.x != null ? opts.x : root.innerWidth / 2, y = opts.y != null ? opts.y : root.innerHeight / 2;
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, sp = (opts.power || 11) * (0.45 + Math.random() * 0.7);
      parts.push({
        img: im,
        x: opts.rain ? Math.random() * root.innerWidth : x,
        y: opts.rain ? -40 - Math.random() * root.innerHeight * 0.6 : y,
        vx: opts.rain ? (Math.random() - 0.5) * 1.5 : Math.cos(a) * sp,
        vy: opts.rain ? 1 + Math.random() * 2 : Math.sin(a) * sp - 4,
        g: opts.rain ? 0.12 : 0.22, w: (opts.size || 40) * (0.6 + Math.random() * 0.6),
        rot: (Math.random() - 0.5) * 1.2, vr: (Math.random() - 0.5) * 0.16, life: opts.life || 150
      });
    }
    if (!raf) raf = root.requestAnimationFrame(loop);
  };

  /* Плавный счётчик очков (dur — длительность, мс) */
  FX.countTo = function (el, to, dur) {
    if (!el) return;
    var from = Number(el.getAttribute('data-val'));
    if (!isFinite(from)) from = to;
    el.setAttribute('data-val', String(to));
    if (from === to || reduced()) { el.textContent = String(to); return; }
    var t0 = performance.now();
    dur = dur || 900;
    if (el._raf) cancelAnimationFrame(el._raf);
    function step(t) {
      var k = Math.min(1, (t - t0) / dur);
      var e = 1 - Math.pow(1 - k, 3);
      el.textContent = String(Math.round(from + (to - from) * e));
      if (k < 1) el._raf = requestAnimationFrame(step);
    }
    el._raf = requestAnimationFrame(step);
  };

  FX.vibrate = function (p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { } };

  /* Не даём экрану погаснуть во время игры (где поддерживается). */
  var lock = null;
  FX.keepAwake = function () {
    try {
      if (!navigator.wakeLock || lock) return;
      navigator.wakeLock.request('screen').then(function (l) {
        lock = l;
        l.addEventListener('release', function () { lock = null; });
      }).catch(function () { });
    } catch (e) { }
  };
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && FX._wantAwake) FX.keepAwake();
  });

  FB.FX = FX;
})(window);
