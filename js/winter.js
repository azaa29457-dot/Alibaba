/* © 2026 azaa29457-dot. TUR TUR — снег и подсветка еловых веток. */
(function (root) {
  'use strict';
  var reduced = root.matchMedia('(prefers-reduced-motion: reduce)');
  var enabled = false, home = false, lights, canvas, ctx, sprites;
  var flakes = [], width = 0, height = 0, t = 0, last = 0, frame = 0;
  var random = Math.random;
  var screenName = '';
  function flightAllowed() {
    return home || screenName === 'lobby' || screenName === 'k-lobby' ||
      (screenName === 'player' && !!document.querySelector('.ph-game-shell .ph-wait'));
  }

  // Точки совпадают с огоньками на прозрачной ветке. Нити свисают под хвоей.
  function corner(side) {
    var phase = side === 'left' ? 0 : 2;
    var sets = ['', '', '', ''], wire = '';
    function bulb(x, y, i, size) {
      sets[(i + phase) % 4] += '<g transform="translate(' + Math.round(x) + ' ' +
        Math.round(y) + ') scale(' + size + ')"><circle r="62" fill="url(#light-' + side +
        ')"/><circle r="13" fill="#ffd263"/><circle r="9" fill="#fffde1"/></g>';
    }
    [[69,146],[253,16],[427,85],[500,52],[650,49],[760,84],[838,65],[1037,49],
      [1151,45],[1367,53],[1564,41],[1703,46],[70,288],[34,371],[36,486],[40,571],[35,639]]
      .forEach(function (p, i) { bulb(p[0], p[1], i, 1); });
    [[315,125,539,408,885,91,7],[885,91,1170,300,1490,56,7],[1490,56,1770,231,2025,-14,6]]
      .forEach(function (a, n) {
        wire += 'M' + a[0] + ' ' + a[1] + 'Q' + a.slice(2,6).join(' ');
        for (var i = 1; i <= a[6]; i++) {
          var v = i / (a[6] + 1), u = 1 - v;
          bulb(u*u*a[0] + 2*u*v*a[2] + v*v*a[4], u*u*a[1] + 2*u*v*a[3] + v*v*a[5], i+n, 1.33);
        }
      });
    return '<svg class="fir fir-' + side + '" viewBox="0 0 2022 778" focusable="false">' +
      '<defs><radialGradient id="light-' + side + '"><stop stop-color="#fffcd1"/>' +
      '<stop offset=".18" stop-color="#ffda70" stop-opacity=".94"/>' +
      '<stop offset=".47" stop-color="#ffac29" stop-opacity=".27"/>' +
      '<stop offset="1" stop-color="#ff880a" stop-opacity="0"/></radialGradient></defs>' +
      '<path d="' + wire + '" fill="none" stroke="#101e28" stroke-width="10"/>' +
      '<path d="' + wire + '" fill="none" stroke="#cca564" stroke-width="4"/>' +
      sets.map(function (s, i) { return '<g class="fairy" style="--delay:-' + (i*1.1 + phase*.7) + 's">' + s + '</g>'; }).join('') +
      [[69,146],[427,85],[760,84],[1151,45],[1564,41]].map(function (p,i) {
        return '<path class="fir-glint" style="--delay:-' + (i*1.56+phase) + 's" transform="translate(' + p.join(' ') +
          ')" fill="#fffff0" d="M0-52 Q3-3 42 0 Q3 3 0 52 Q-3 3-42 0 Q-3-3 0-52"/>';
      }).join('') +
      '</svg>';
  }

  function placeLights() {
    if (!enabled) return;
    if (!lights) {
      lights = document.createElement('div');
      lights.id = 'nyCorner';
      lights.setAttribute('aria-hidden', 'true');
      lights.innerHTML = '<i class="pendant"></i><i class="pendant"></i>' + corner('left') + corner('right');
    }
    // Закрепляем у краёв окна независимо от прокрутки и высоты меню.
    document.body.appendChild(lights);
  }

  // Три расфокусировки заготавливаем один раз, без фильтров в цикле отрисовки.
  function sprite(core, edge) {
    var img = document.createElement('canvas');
    img.width = img.height = 48;
    var c = img.getContext('2d'), g = c.createRadialGradient(24,24,0,24,24,24);
    g.addColorStop(0, '#fff');
    g.addColorStop(core, 'rgba(246,252,255,' + edge + ')');
    g.addColorStop(1, 'rgba(217,240,255,0)');
    c.fillStyle = g;
    c.fillRect(0,0,48,48);
    return img;
  }
  function crystal() {
    var img = document.createElement('canvas');
    img.width = img.height = 48;
    var c = img.getContext('2d');
    c.strokeStyle = '#f8fdff'; c.lineWidth = 3; c.lineCap = 'round';
    c.translate(24,24);
    for (var i = 0; i < 6; i++) {
      c.rotate(Math.PI / 3);
      c.beginPath(); c.moveTo(0,0); c.lineTo(0,21);
      c.moveTo(-6,16); c.lineTo(0,11); c.lineTo(6,16); c.stroke();
    }
    return img;
  }
  function spawn(initial) {
    var z = Math.pow(random(), 1.65), close = z > .91;
    var r = (.95 + z * 3.35) * (.76 + random() * .49) * (close ? 1.85 : 1);
    return {
      x: random() * (width+40) - 20, y: initial ? random()*height : -r,
      z: z, r: r, img: sprites[close ? 2 : z < .25 ? 0 : 1], crystal: z > .78 && z < .91,
      speed: (24 + 67*z) * (.72 + .54*random()), drift: random()*14 - 7,
      rate: .56 + random()*1.1, phase: random()*Math.PI*2,
      alpha: (.44 + .55*random()) * (close ? .58 : z < .18 ? .78 : 1)
    };
  }
  function resize() {
    if (!ctx || !canvas) return;
    var w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    // Ограничиваем размер буфера на проекторах 4K и экранах Retina.
    var dpr = Math.min(root.devicePixelRatio || 1, 1.65, Math.sqrt(2600000/(w*h)));
    if (width && height) flakes.forEach(function (f) { f.x *= w/width; f.y *= h/height; });
    width = w; height = h;
    canvas.width = Math.round(w*dpr); canvas.height = Math.round(h*dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Во время игры оставляем больше свободного места для вопросов и ответов.
    var density = 38 + w*h/3550;
    var count = Math.round(home ? Math.min(792, density*1.8) : Math.min(616, density*.7));
    if (flakes.length > count) flakes.length = count;
    while (flakes.length < count) flakes.push(spawn(true));
  }
  function draw(now) {
    frame = root.requestAnimationFrame(draw);
    if (last && now - last < (home ? 15 : 30)) return;
    var dt = last ? Math.min((now-last)/1000, .065) : 0;
    last = now; t += dt;
    if (root.FB.Sleigh) root.FB.Sleigh.tick(dt, width, height, flightAllowed());
    ctx.clearRect(0, 0, width, height);
    // Общий ветер меняет направление плавно, у каждой снежинки свой период и скорость.
    var wind = 7 + 13*Math.sin(t*.46) + 5*Math.cos(t*.19);
    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i], phase = f.rate*t + f.phase;
      f.x += (f.drift + (wind + 15*Math.sin(phase) + 4*Math.cos(phase*2.13)) * (.4+f.z))*dt;
      f.y += f.speed * (1 + .09*Math.sin(phase*1.3))*dt;
      if (f.y > height + f.r) { flakes[i] = spawn(false); continue; }
      if (f.x > width+20) f.x -= width+40;
      else if (f.x < -20) f.x += width+40;
      ctx.globalAlpha = f.alpha * (.87 + .13*Math.sin(phase*1.7));
      if (home && f.crystal) {
        ctx.save(); ctx.translate(f.x,f.y); ctx.rotate(phase*.47);
        ctx.drawImage(sprites[3], -2*f.r, -2*f.r, f.r*4, f.r*4);
        ctx.restore();
      } else ctx.drawImage(f.img, f.x-f.r, f.y-f.r, f.r*2, f.r*2);
    }
  }
  function sync() {
    if (frame) root.cancelAnimationFrame(frame);
    frame = last = 0;
    if (!enabled || reduced.matches) {
      if (root.FB.Sleigh) root.FB.Sleigh.clear();
      if (canvas) canvas.remove();
      canvas = ctx = null;
      flakes.length = width = height = 0;
      return;
    }
    if (document.hidden) return;
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.id = 'nySnow';
      canvas.setAttribute('aria-hidden','true');
      ctx = canvas.getContext('2d');
      if (!ctx) { canvas = null; return; }
      if (!sprites) sprites = [sprite(.4,.88), sprite(.48,.97), sprite(.28,.65), crystal()];
      document.body.appendChild(canvas);
    }
    resize();
    frame = root.requestAnimationFrame(draw);
  }
  root.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', sync);
  if (reduced.addEventListener) reduced.addEventListener('change', sync);
  else reduced.addListener(sync);

  root.FB.Winter = {
    setEnabled: function (on) {
      if (on === enabled) return;
      enabled = on;
      document.body.classList.toggle('ny-on', on);
      if (on) placeLights();
      else if (lights) lights.remove();
      sync();
    },
    screen: function (name) {
      var wasHome = home;
      screenName = name;
      home = name === 'home';
      if (root.FB.Sleigh && !flightAllowed()) root.FB.Sleigh.tick(0, width, height, false);
      if (home !== wasHome) resize();
    }
  };
})(window);
