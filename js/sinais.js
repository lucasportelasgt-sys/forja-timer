/*
 * sinais.js — bipes, voz, vibração e "tela sempre acesa".
 *
 * Os sons são gerados pelo próprio navegador (não há arquivos de áudio),
 * então funcionam sem internet.
 *
 * Importante no iPhone: som e voz só são liberados depois de um toque
 * da pessoa. Por isso `destravar()` é chamado no botão "Iniciar".
 */
(function () {
  'use strict';

  const CHAVE_OPCOES = 'portela-timer:opcoes';
  const opcoes = Object.assign({ som: true, voz: true, vibracao: true }, lerOpcoes());

  function lerOpcoes() {
    try { return JSON.parse(localStorage.getItem(CHAVE_OPCOES)) || {}; } catch (e) { return {}; }
  }
  function salvarOpcoes() {
    try { localStorage.setItem(CHAVE_OPCOES, JSON.stringify(opcoes)); } catch (e) { /* ignora */ }
  }

  // ---------- Som ----------
  let ctx = null;
  function audio() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  // Toca uma nota: frequência (Hz), duração (s), atraso (s).
  // Qualquer problema de som é ignorado: o relógio nunca pode travar por causa dele.
  function nota(freq, dur, atraso, volume, forma) {
    try { tocarNota(freq, dur, atraso, volume, forma); } catch (e) { /* sem som */ }
  }
  function tocarNota(freq, dur, atraso, volume, forma) {
    const a = audio();
    if (!a) return;
    const t0 = a.currentTime + (atraso || 0);
    const osc = a.createOscillator();
    const g = a.createGain();
    osc.type = forma || 'square';
    osc.frequency.value = freq;
    const v = volume || 0.25;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(v, t0 + 0.01);
    g.gain.setValueAtTime(v, Math.max(t0 + 0.01, t0 + dur - 0.03));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(dur, 0.02));
    osc.connect(g);
    g.connect(a.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  // Bipe curto dos 3 últimos segundos
  function bipe() {
    if (opcoes.som) nota(880, 0.12, 0, 0.22);
    vibrar(60);
  }

  // Som da troca de fase: diferente para "começar a treinar" e "parar"
  function trocaFase(tipo) {
    if (opcoes.som) {
      if (tipo === 'execucao') {          // subida aguda: VAI!
        nota(988, 0.12, 0, 0.3); nota(1319, 0.35, 0.13, 0.3);
      } else if (tipo === 'fim') {        // fanfarra curta
        nota(784, 0.15, 0, 0.3, 'triangle'); nota(988, 0.15, 0.16, 0.3, 'triangle'); nota(1319, 0.5, 0.32, 0.3, 'triangle');
      } else {                            // descida grave: descansa
        nota(660, 0.15, 0, 0.28, 'triangle'); nota(440, 0.35, 0.16, 0.28, 'triangle');
      }
    }
    vibrar(tipo === 'execucao' ? [250, 80, 250] : tipo === 'fim' ? [400, 100, 400, 100, 400] : 400);
  }

  // ---------- Vibração (Android; o iPhone não permite pelo navegador) ----------
  function vibrar(padrao) {
    if (!opcoes.vibracao || !navigator.vibrate) return;
    try { navigator.vibrate(padrao); } catch (e) { /* ignora */ }
  }

  // ---------- Voz ----------
  let vozPt = null;
  function escolherVoz() {
    if (!('speechSynthesis' in window)) return;
    const vozes = speechSynthesis.getVoices();
    vozPt = vozes.find(function (v) { return /pt[-_]BR/i.test(v.lang); }) ||
            vozes.find(function (v) { return /^pt/i.test(v.lang); }) || null;
  }
  if ('speechSynthesis' in window) {
    escolherVoz();
    speechSynthesis.addEventListener && speechSynthesis.addEventListener('voiceschanged', escolherVoz);
  }

  function falar(texto) {
    if (!opcoes.voz || !texto || !('speechSynthesis' in window)) return;
    try {
      speechSynthesis.cancel(); // não deixa frases acumularem
      const u = new SpeechSynthesisUtterance(texto);
      u.lang = 'pt-BR';
      if (vozPt) u.voice = vozPt;
      u.rate = 1.05;
      u.volume = 1;
      speechSynthesis.speak(u);
    } catch (e) { /* ignora */ }
  }
  function calar() {
    if ('speechSynthesis' in window) try { speechSynthesis.cancel(); } catch (e) { /* ignora */ }
  }

  // Chamado num toque da pessoa: libera som e voz no iPhone
  function destravar() {
    const a = audio();
    if (a) nota(1, 0.02, 0, 0.0001); // som mudo só para liberar
    if ('speechSynthesis' in window && opcoes.voz) {
      try {
        const u = new SpeechSynthesisUtterance(' ');
        u.volume = 0;
        speechSynthesis.speak(u);
      } catch (e) { /* ignora */ }
    }
  }

  // ---------- Tela sempre acesa ----------
  let trava = null;
  let querTelaAcesa = false;
  async function pedirTrava() {
    if (!querTelaAcesa || !('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
    try {
      trava = await navigator.wakeLock.request('screen');
      trava.addEventListener('release', function () { trava = null; });
    } catch (e) { trava = null; }
  }
  function manterTelaAcesa(sim) {
    querTelaAcesa = sim;
    if (sim) pedirTrava();
    else if (trava) { trava.release().catch(function () {}); trava = null; }
  }
  // O celular solta a trava quando a tela apaga ou troca de app; pedimos de novo ao voltar
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') {
      if (querTelaAcesa && !trava) pedirTrava();
      if (ctx && ctx.state === 'suspended') ctx.resume();
    }
  });

  window.Sinais = {
    opcoes: opcoes,
    mudarOpcao: function (nome, valor) { opcoes[nome] = valor; salvarOpcoes(); if (nome === 'voz' && !valor) calar(); },
    temVibracao: function () { return !!navigator.vibrate; },
    temTelaAcesa: function () { return 'wakeLock' in navigator; },
    bipe: bipe,
    trocaFase: trocaFase,
    falar: falar,
    calar: calar,
    destravar: destravar,
    manterTelaAcesa: manterTelaAcesa
  };
})();
