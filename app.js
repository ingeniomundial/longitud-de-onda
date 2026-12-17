(function () {
  'use strict';

  var L = window.WL_LOGIC;
  var SPECTRA = window.SPECTRA;
  var KEY = 'longitud-de-onda.v1';

  var SCORE_COLORS = { 4: '#b7e36a', 3: '#ffc247', 2: '#ff7a5c', 0: '#ff5f7a' };
  var TEAM_COLORS = ['#6cc4ff', '#ff8fb1', '#b39bff', '#ffd166'];
  var DEFAULT_PALETTE = { a: '#c3ef72', b: '#b39bff' };

  var S = null;                                   // la partida en curso
  var ui = { sound: true, dragging: false, lastTick: 0 };
  var el = {};

  function $(id) { return document.getElementById(id); }

  /* ================= color de la ronda ================= */
  function rgba(hex, alpha) {
    var h = String(hex || '').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    if (isNaN(n)) return 'rgba(255,255,255,' + alpha + ')';
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + alpha + ')';
  }

  function applyPalette(spectrum) {
    var p = (spectrum && window.PALETTES && window.PALETTES[spectrum.p]) || DEFAULT_PALETTE;
    var st = document.documentElement.style;
    st.setProperty('--pa', p.a);
    st.setProperty('--pb', p.b);
    st.setProperty('--pa-18', rgba(p.a, 0.18));
    st.setProperty('--pa-28', rgba(p.a, 0.30));
    st.setProperty('--pb-16', rgba(p.b, 0.16));
    st.setProperty('--pb-28', rgba(p.b, 0.30));
  }

  /* ================= guardado ================= */
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify({ game: S, sound: ui.sound })); } catch (e) {}
  }
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return null;
      var d = JSON.parse(raw);
      if (!d || !d.game || !d.game.teams || !d.game.teams.length) return null;
      ui.sound = d.sound !== false;
      return d.game;
    } catch (e) { return null; }
  }
  function wipe() { try { localStorage.removeItem(KEY); } catch (e) {} }

  /* ================= sonido ================= */
  var ac = null;
  function audio() {
    if (!ui.sound) return null;
    var C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    if (!ac) { try { ac = new C(); } catch (e) { return null; } }
    if (ac.state === 'suspended') { try { ac.resume(); } catch (e) {} }
    return ac;
  }
  function tone(freq, dur, delay, vol, type) {
    var c = audio();
    if (!c) return;
    var t0 = c.currentTime + (delay || 0);
    var o = c.createOscillator();
    var g = c.createGain();
    o.type = type || 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol == null ? 0.05 : vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(c.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }
  function tick() {
    var now = Date.now();
    if (now - ui.lastTick < 55) return;
    ui.lastTick = now;
    tone(1180, 0.035, 0, 0.016, 'triangle');
  }
  function fanfare(gain) {
    if (gain === 4) { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.22, i * 0.075, 0.05); }); }
    else if (gain === 3) { [523, 659, 784].forEach(function (f, i) { tone(f, 0.2, i * 0.08, 0.045); }); }
    else if (gain === 2) { [440, 587].forEach(function (f, i) { tone(f, 0.22, i * 0.09, 0.04); }); }
    else { [330, 247].forEach(function (f, i) { tone(f, 0.26, i * 0.11, 0.045); }); }
  }
  function buzz(ms) { if (navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) {} } }

  /* ================= confeti ================= */
  function confetti() {
    var box = el.confetti;
    if (!box) return;
    var colors = ['#b7e36a', '#ffffff', '#c3ef72', '#8fd14f', '#f5f5f7'];
    for (var i = 0; i < 44; i++) {
      var p = document.createElement('i');
      p.style.left = (Math.random() * 100) + '%';
      p.style.background = colors[i % colors.length];
      p.style.animationDuration = (1.6 + Math.random() * 1.4) + 's';
      p.style.animationDelay = (Math.random() * 0.35) + 's';
      p.style.opacity = 0.6 + Math.random() * 0.4;
      box.appendChild(p);
    }
    setTimeout(function () { box.innerHTML = ''; }, 3600);
  }

  /* ================= partida ================= */
  function newGame(names, target) {
    S = {
      teams: names.map(function (n) { return { name: n, score: 0 }; }),
      target: target || 10,
      round: 0,
      psychic: 0,
      spectrum: { a: '', b: '' },
      center: 0.5,
      clue: '',
      guess: 0.5,
      used: [],
      gain: 0,
      snapshot: null,
      phase: 'handoff'
    };
    nextRound();
  }

  function nextRound() {
    S.round += 1;
    S.psychic = (S.round - 1) % S.teams.length;
    var idx = L.pickSpectrum(SPECTRA.length, S.used);
    S.used.push(idx);
    S.spectrum = SPECTRA[idx];
    S.center = L.pickCenter();
    S.clue = '';
    S.guess = 0.5;
    S.gain = 0;
    S.snapshot = null;
    S.phase = 'handoff';
    render();
    save();
  }

  function lockGuess() {
    S.snapshot = { scores: S.teams.map(function (t) { return t.score; }), guess: S.guess };
    S.gain = L.scoreFor(S.guess, S.center);
    S.teams[S.psychic].score += S.gain;
    S.phase = 'reveal';
    render();
    save();
    fanfare(S.gain);
    buzz(S.gain ? 18 : 40);
    if (S.gain === 4) confetti();
  }

  function afterReveal() {
    var top = 0;
    S.teams.forEach(function (t) { if (t.score > top) top = t.score; });
    if (top >= S.target) { S.phase = 'win'; render(); save(); return; }
    nextRound();
  }

  function undo() {
    if (!S.snapshot) return;
    S.teams.forEach(function (t, i) { t.score = S.snapshot.scores[i]; });
    S.guess = S.snapshot.guess;
    S.gain = 0;
    S.snapshot = null;
    S.phase = 'guess';
    render();
    save();
  }

  /* ================= pintado ================= */
  function setSpan(node, span) {
    if (!node) return;
    node.style.left = (span[0] * 100) + '%';
    node.style.width = Math.max(0, (span[1] - span[0]) * 100) + '%';
    node.hidden = false;
  }

  function paintBand(plate, edge, mid, core, center) {
    var b = L.bandFor(center);
    setSpan(plate, b.edge);
    setSpan(edge, b.edge);
    setSpan(mid, b.mid);
    setSpan(core, b.core);
  }

  function hideBand() {
    for (var i = 0; i < arguments.length; i++) {
      if (arguments[i]) arguments[i].hidden = true;
    }
  }

  function renderScores() {
    var box = el.scores;
    box.innerHTML = '';
    if (!S) return;
    S.teams.forEach(function (t, i) {
      var tc = TEAM_COLORS[i % TEAM_COLORS.length];
      var c = document.createElement('div');
      c.className = 'team-pill' + (i === S.psychic ? ' on' : '');
      c.style.setProperty('--tc', tc);
      var dot = document.createElement('i');
      var nm = document.createElement('span');
      nm.textContent = t.name;
      var pts = document.createElement('b');
      pts.textContent = String(t.score);
      c.appendChild(dot);
      c.appendChild(nm);
      c.appendChild(pts);
      box.appendChild(c);
    });
  }

  function show(name) {
    var screens = document.querySelectorAll('.screen');
    for (var i = 0; i < screens.length; i++) {
      screens[i].classList.toggle('is-active', screens[i].dataset.screen === name);
    }
    var active = document.querySelector('.screen.is-active');
    if (active && active.scrollTop) active.scrollTop = 0;
  }

  function render() {
    el.bar.hidden = !S || S.phase === 'handoff';
    el.handoff.hidden = !(S && S.phase === 'handoff');

    if (!S) { applyPalette(null); show('home'); return; }

    renderScores();
    applyPalette(S.spectrum);

    if (S.phase === 'handoff') {
      el.handoffKicker.textContent = 'Ronda ' + S.round;
      el.handoffName.textContent = S.teams[S.psychic].name;
      show('clue');
    } else if (S.phase === 'clue') {
      el.clueKicker.textContent = 'Ronda ' + S.round + ' · ' + S.teams[S.psychic].name;
      el.cluePoleA.textContent = S.spectrum.a;
      el.cluePoleB.textContent = S.spectrum.b;
      paintBand(el.cluePlate, el.clueEdge, el.clueMid, el.clueCore, S.center);
      el.cluePin.style.setProperty('--pos', S.center);
      el.clueInput.value = S.clue;
      show('clue');
    } else if (S.phase === 'guess') {
      var others = S.teams.filter(function (t, i) { return i !== S.psychic; })
        .map(function (t) { return t.name; });
      el.guessKicker.textContent = 'Ronda ' + S.round +
        (others.length === 1 ? ' · adivina ' + others[0] : ' · adivinan ' + others.join(' y '));
      el.guessClue.textContent = S.clue;
      el.guessClue.hidden = !S.clue;
      el.guessPoleA.textContent = S.spectrum.a;
      el.guessPoleB.textContent = S.spectrum.b;
      hideBand(el.guessEdge, el.guessMid, el.guessCore);
      setNeedle(S.guess, false);
      show('guess');
    } else if (S.phase === 'reveal') {
      var g = S.gain;
      el.gain.textContent = g > 0 ? '+' + g : '0';
      el.gain.style.setProperty('--gain-color', SCORE_COLORS[g] || SCORE_COLORS[0]);
      el.revNeedle.style.setProperty('--nc', SCORE_COLORS[g] || SCORE_COLORS[0]);
      el.gainLine.textContent = g === 4 ? 'En el centro. Punto redondo.'
        : g === 3 ? 'Dentro de la banda, muy cerca.'
        : g === 2 ? 'En el borde de la banda.'
        : 'Fuera. La banda estaba en otro sitio.';
      el.revPoleA.textContent = S.spectrum.a;
      el.revPoleB.textContent = S.spectrum.b;
      paintBand(el.revPlate, el.revEdge, el.revMid, el.revCore, S.center);
      setNeedle(S.guess, true);
      var b = L.bandFor(S.center);
      el.revDetail.textContent = 'Aguja en ' + L.pct(S.guess) + ' % · banda ' +
        L.pct(b.edge[0]) + '–' + L.pct(b.edge[1]) + ' %';
      el.revClue.textContent = S.clue;
      el.revClue.hidden = !S.clue;
      el.btnUndo.hidden = !S.snapshot;
      show('reveal');
    } else if (S.phase === 'win') {
      var sorted = S.teams.map(function (t, i) { return { t: t, i: i }; })
        .sort(function (a, b2) { return b2.t.score - a.t.score; });
      var best = sorted[0].t.score;
      var winners = sorted.filter(function (x) { return x.t.score === best; });

      el.winTitle.innerHTML = '';
      if (winners.length > 1) {
        el.winTitle.appendChild(document.createTextNode('Empate'));
      } else {
        el.winTitle.appendChild(document.createTextNode('Gana '));
        var sp = document.createElement('span');
        sp.textContent = winners[0].t.name;
        sp.style.setProperty('--win-color', TEAM_COLORS[winners[0].i % TEAM_COLORS.length]);
        el.winTitle.appendChild(sp);
      }
      el.winSub.textContent = winners.length > 1
        ? winners.map(function (w) { return w.t.name; }).join(' y ') + ', a ' + best + ' puntos.'
        : best + ' puntos en ' + S.round + ' rondas.';

      el.winBoard.innerHTML = '';
      sorted.forEach(function (x, pos) {
        var row = document.createElement('div');
        row.className = 'rank-row' + (pos === 0 ? ' first' : '');
        row.style.setProperty('--tc', TEAM_COLORS[x.i % TEAM_COLORS.length]);
        var p = document.createElement('span');
        p.className = 'rr-pos';
        p.textContent = String(pos + 1);
        var nm = document.createElement('span');
        nm.className = 'rr-name';
        nm.textContent = x.t.name;
        var pts = document.createElement('span');
        pts.className = 'rr-pts';
        pts.textContent = String(x.t.score);
        row.appendChild(p);
        row.appendChild(nm);
        row.appendChild(pts);
        el.winBoard.appendChild(row);
      });
      show('win');
    }
  }

  function setNeedle(pos, locked) {
    S.guess = L.clamp01(pos);
    var t = el.dial;
    t.style.setProperty('--pos', S.guess);
    t.setAttribute('aria-valuenow', String(L.pct(S.guess)));
    el.revNeedle.style.setProperty('--pos', S.guess);
    if (!locked) el.needle.classList.remove('locked');
  }

  /* ================= aguja ================= */
  function posFromEvent(e) {
    var r = el.dial.getBoundingClientRect();
    if (!r.width) return 0.5;
    return (e.clientX - r.left) / r.width;
  }

  function wireDial() {
    var t = el.dial;
    t.addEventListener('pointerdown', function (e) {
      ui.dragging = true;
      t.classList.add('dragging');
      try { t.setPointerCapture(e.pointerId); } catch (err) {}
      setNeedle(posFromEvent(e), false);
      tick();
      e.preventDefault();
    });
    t.addEventListener('pointermove', function (e) {
      if (!ui.dragging) return;
      setNeedle(posFromEvent(e), false);
      tick();
    });
    function end() {
      if (!ui.dragging) return;
      ui.dragging = false;
      t.classList.remove('dragging');
      save();
    }
    t.addEventListener('pointerup', end);
    t.addEventListener('pointercancel', end);
    t.addEventListener('pointerleave', end);

    t.addEventListener('keydown', function (e) {
      var step = e.shiftKey ? 0.05 : 0.01;
      var v = S ? S.guess : 0.5;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { setNeedle(v - step, false); tick(); e.preventDefault(); }
      else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { setNeedle(v + step, false); tick(); e.preventDefault(); }
      else if (e.key === 'Home') { setNeedle(0, false); e.preventDefault(); }
      else if (e.key === 'End') { setNeedle(1, false); e.preventDefault(); }
    });
  }

  /* ================= preparación ================= */
  var setup = { teams: 2, target: 10, names: [] };

  function defaultName(i) { return 'Equipo ' + (i + 1); }

  function renderSetup() {
    var i;
    var tb = el.segTeams.querySelectorAll('button');
    for (i = 0; i < tb.length; i++) {
      tb[i].classList.toggle('on', Number(tb[i].dataset.v) === setup.teams);
    }
    var tt = el.segTarget.querySelectorAll('button');
    for (i = 0; i < tt.length; i++) {
      tt[i].classList.toggle('on', Number(tt[i].dataset.v) === setup.target);
    }

    el.names.innerHTML = '';
    for (i = 0; i < setup.teams; i++) {
      var row = document.createElement('div');
      row.className = 'srow name-row';
      var idx = document.createElement('span');
      idx.className = 'idx';
      idx.style.setProperty('--tc', TEAM_COLORS[i % TEAM_COLORS.length]);
      idx.textContent = String(i + 1);
      var input = document.createElement('input');
      input.className = 'rin';
      input.type = 'text';
      input.maxLength = 18;
      input.autocomplete = 'off';
      input.value = setup.names[i] || defaultName(i);
      input.setAttribute('aria-label', 'Nombre del equipo ' + (i + 1));
      input.dataset.i = String(i);
      row.appendChild(idx);
      row.appendChild(input);
      el.names.appendChild(row);
    }

    var inputs = el.names.querySelectorAll('input');
    for (i = 0; i < inputs.length; i++) {
      inputs[i].addEventListener('input', function (e) {
        setup.names[Number(e.target.dataset.i)] = e.target.value;
      });
      inputs[i].addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); startFromSetup(); }
      });
    }
    show('setup');
  }

  function startFromSetup() {
    var names = [];
    for (var i = 0; i < setup.teams; i++) {
      var n = (setup.names[i] || '').trim() || defaultName(i);
      names.push(n.slice(0, 18));
    }
    newGame(names, setup.target);
  }

  /* ================= arranque ================= */
  function cache() {
    ['bar', 'scores', 'btnSound', 'btnQuit', 'btnNew', 'btnRules',
      'segTeams', 'segTarget', 'names', 'btnStart', 'btnBack',
      'clueKicker', 'cluePoleA', 'cluePoleB', 'cluePlate', 'clueEdge', 'clueMid', 'clueCore', 'cluePin',
      'clueInput', 'btnClueDone',
      'handoff', 'handoffKicker', 'handoffName', 'handoffGo',
      'guessKicker', 'guessClue', 'guessPoleA', 'guessPoleB', 'dial', 'needle',
      'guessEdge', 'guessMid', 'guessCore', 'btnLock',
      'gain', 'gainLabel', 'gainLine', 'revPoleA', 'revPoleB', 'revPlate', 'revEdge', 'revMid', 'revCore',
      'revNeedle', 'revDetail', 'revClue', 'btnNext', 'btnUndo',
      'winTitle', 'winSub', 'winBoard', 'btnAgain', 'btnHome',
      'rules', 'sheetBack', 'btnCloseRules', 'confetti'
    ].forEach(function (id) { el[id] = $(id); });
  }

  function giveClue() {
    if (!S || S.phase !== 'clue') return;
    // La pista es opcional: si no hay texto, se dice en voz alta.
    var txt = (el.clueInput.value || '').trim();
    S.clue = txt.slice(0, 60);
    S.guess = 0.5;
    S.phase = 'guess';
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    render();
    save();
    tone(660, 0.12, 0, 0.04);
  }

  function wire() {
    el.btnNew.addEventListener('click', function () {
      setup.names = [];
      renderSetup();
    });
    el.btnBack.addEventListener('click', function () { show('home'); });
    el.btnStart.addEventListener('click', startFromSetup);

    el.segTeams.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      setup.teams = Number(b.dataset.v);
      renderSetup();
    });
    el.segTarget.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      setup.target = Number(b.dataset.v);
      renderSetup();
    });

    el.btnRules.addEventListener('click', function () { el.rules.hidden = false; });
    el.btnCloseRules.addEventListener('click', function () { el.rules.hidden = true; });
    el.sheetBack.addEventListener('click', function () { el.rules.hidden = true; });

    el.handoffGo.addEventListener('click', function () {
      if (!S || S.phase !== 'handoff') return;
      S.phase = 'clue';
      render();
      save();
      setTimeout(function () { try { el.clueInput.focus(); } catch (e) {} }, 120);
    });

    el.clueInput.addEventListener('input', function () {
      S.clue = el.clueInput.value;
      save();
    });
    el.clueInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); giveClue(); }
    });

    el.btnClueDone.addEventListener('click', giveClue);
    el.btnLock.addEventListener('click', function () { if (S && S.phase === 'guess') lockGuess(); });
    el.btnNext.addEventListener('click', function () { if (S && S.phase === 'reveal') afterReveal(); });
    el.btnUndo.addEventListener('click', function () { if (S && S.phase === 'reveal') undo(); });

    el.btnSound.addEventListener('click', function () {
      ui.sound = !ui.sound;
      el.btnSound.setAttribute('aria-pressed', ui.sound ? 'true' : 'false');
      save();
      if (ui.sound) tick();
    });

    el.btnQuit.addEventListener('click', function () {
      if (!confirm('¿Salir de la partida? Se pierde la puntuación.')) return;
      S = null;
      wipe();
      render();
    });

    el.btnAgain.addEventListener('click', function () {
      var names = S ? S.teams.map(function (t) { return t.name; }) : ['Equipo 1', 'Equipo 2'];
      var target = S ? S.target : 10;
      newGame(names, target);
    });
    el.btnHome.addEventListener('click', function () {
      S = null;
      wipe();
      render();
    });

    wireDial();
  }

  function boot() {
    cache();
    wire();
    el.btnSound.setAttribute('aria-pressed', ui.sound ? 'true' : 'false');
    var saved = load();
    if (saved) { S = saved; render(); }
    else { show('home'); }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
