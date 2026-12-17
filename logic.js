/* Reglas puras del juego. Sin DOM, para poder probarlas con node. */
(function (global) {
  'use strict';

  // Los tres tramos miden exactamente lo mismo: ZONE de la barra cada uno.
  // Como van uno dentro de otro, se guardan como distancia al centro (mitades).
  var ZONE = 0.17 / 3;      // ancho total de cada tramo (4, 3 y 2)
  var CORE = ZONE / 2;      // mitad del tramo de 4 puntos
  var MID = ZONE;           // mitad del tramo de 3 puntos
  var EDGE = ZONE * 1.5;    // mitad del tramo de 2 puntos (banda completa)
  var ZONE_PCT = ZONE * 100; // 5,67 % de la barra por tramo

  function clamp01(x) {
    return x < 0 ? 0 : x > 1 ? 1 : x;
  }

  // Puntos según lo lejos que haya quedado la aguja del centro de la banda.
  function scoreFor(guess, center) {
    var d = Math.abs(clamp01(guess) - center);
    if (d <= CORE) return 4;
    if (d <= MID) return 3;
    if (d <= EDGE) return 2;
    return 0;
  }

  // Bordes de cada zona, para pintarlas.
  function bandFor(center) {
    return {
      center: center,
      core: [clamp01(center - CORE), clamp01(center + CORE)],
      mid: [clamp01(center - MID), clamp01(center + MID)],
      edge: [clamp01(center - EDGE), clamp01(center + EDGE)]
    };
  }

  // Centro de la banda: nunca pegado a los extremos.
  function pickCenter(rng) {
    var r = rng || Math.random;
    return 0.16 + r() * 0.68;
  }

  // Un espectro que no haya salido en esta partida.
  function pickSpectrum(count, used, rng) {
    var r = rng || Math.random;
    var free = [];
    var i;
    for (i = 0; i < count; i++) {
      if (!used || used.indexOf(i) === -1) free.push(i);
    }
    var pool = free.length ? free : (function () {
      var all = [];
      for (i = 0; i < count; i++) all.push(i);
      return all;
    })();
    return pool[Math.floor(r() * pool.length)];
  }

  function pct(x) {
    return Math.round(clamp01(x) * 100);
  }

  global.WL_LOGIC = {
    ZONE: ZONE,
    ZONE_PCT: ZONE_PCT,
    CORE: CORE,
    MID: MID,
    EDGE: EDGE,
    clamp01: clamp01,
    scoreFor: scoreFor,
    bandFor: bandFor,
    pickCenter: pickCenter,
    pickSpectrum: pickSpectrum,
    pct: pct
  };
})(typeof window !== 'undefined' ? window : globalThis);
