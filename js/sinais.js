/*
 * sinais.js — bipes, voz, vibração e "tela sempre acesa".
 *
 * Os sons são gerados pelo próprio navegador (não há arquivos de áudio),
 * então funcionam sem internet.
 *
 * Importante no iPhone: som e voz só são liberados depois de um toque
 * da pessoa. Por isso "destravar()" é chamado no botão "Iniciar".
 */
(function () {
  'use strict';

  const CHAVE_OPCOES = 'portela-timer:opcoes';
  const opcoes = Object.assign({ som: true, voz: true, vibracao: true, bloqueio: false }, lerOpcoes());

  function lerOpcoes() {
    try { return JSON.parse(localStorage.getItem(CHAVE_OPCOES)) || {}; } catch (e) { return {}; }
  }
  function salvarOpcoes() {
    try { localStorage.setItem(CHAVE_OPCOES, JSON.stringify(opcoes)); } catch (e) { /* ignora */ }
  }

  // ---------- Som ----------
  // O iPhone pode "interromper" o som (notificação, ligação, a própria voz).
  // Por isso: qualquer estado diferente de "running" tenta religar, e num
  // toque da pessoa, se não religou, criamos um canal de som novo.
  let ctx = null;
  function novoCanal() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (ctx) try { ctx.close(); } catch (e) { /* ignora */ }
    ctx = new AC();
    return ctx;
  }
  function religar() {
    if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') {
      try { const p = ctx.resume(); if (p && p.catch) p.catch(function () {}); } catch (e) { /* ignora */ }
    }
  }
  function audio() {
    if (!ctx || ctx.state === 'closed') novoCanal();
    religar();
    return ctx;
  }
  // Chamado em qualquer toque na tela do treino
  function reativarSom() {
    try {
      if (!ctx || ctx.state === 'closed') { novoCanal(); return; }
      if (ctx.state !== 'running') {
        const velho = ctx;
        religar();
        setTimeout(function () {
          if (ctx === velho && velho.state !== 'running') { novoCanal(); nota(1, 0.02, 0, 0.0001); }
        }, 300);
      }
    } catch (e) { /* ignora */ }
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
    vibrar(150);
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
  // Duas opções: voz feminina ou masculina, sempre do Brasil.
  // Os celulares não dizem se a voz é de homem ou de mulher, então
  // reconhecemos pelo nome (Luciana, Maria, Felipe, Daniel...). Se o celular
  // não tiver a voz pedida, usamos a voz do Brasil que houver, com o tom
  // ajustado (mais agudo para feminina, mais grave para masculina).
  const VELOCIDADES = { devagar: 0.85, normal: 1.05, rapido: 1.3 };
  if (!VELOCIDADES[opcoes.vozVelocidade]) opcoes.vozVelocidade = 'normal';
  if (opcoes.vozGenero !== 'masculina') opcoes.vozGenero = 'feminina';

  const FEMININAS = /luciana|maria|francisca|fernanda|vit[oó]ria|raquel|thalita|leila|brenda|giovanna|let[ií]cia|manuela|yara|elza|camila|helo[ií]sa|ana\b|female|feminina|mulher/i;
  const MASCULINAS = /felipe|daniel|ant[oô]nio|f[aá]bio|j[uú]lio|humberto|donato|nicolau|val[eé]rio|cristiano|ricardo|male\b|masculin|homem/i;
  function generoDaVoz(v) {
    if (MASCULINAS.test(v.name) && !/female/i.test(v.name)) return 'masculina';
    if (FEMININAS.test(v.name)) return 'feminina';
    return null; // não dá para saber pelo nome
  }

  let vozPt = null;
  let tomVoz = 1;
  function vozesBrasil() {
    if (!('speechSynthesis' in window)) return [];
    return speechSynthesis.getVoices().filter(function (v) { return /^pt[-_]BR/i.test(v.lang); });
  }
  // Para cada gênero: a voz usada e se ela é "de verdade" daquele gênero
  function vozPara(genero) {
    const vozes = vozesBrasil();
    if (!vozes.length) return null;
    // vozes do próprio celular (offline) primeiro: funcionam sem internet
    const ordenadas = vozes.slice().sort(function (a, b) { return (b.localService ? 1 : 0) - (a.localService ? 1 : 0); });
    const certa = ordenadas.find(function (v) { return generoDaVoz(v) === genero; });
    if (certa) return { voz: certa, exata: true };
    const neutra = ordenadas.find(function (v) { return generoDaVoz(v) === null; }) || ordenadas[0];
    // sem gênero no nome conta como feminina (é o padrão dos celulares)
    return { voz: neutra, exata: genero === 'feminina' && generoDaVoz(neutra) === null };
  }
  function escolherVoz() {
    const r = vozPara(opcoes.vozGenero);
    vozPt = r ? r.voz : null;
    // Voz sem gênero no nome (ex.: "Português do Brasil" do Android) costuma ser feminina
    const generoReal = r ? (generoDaVoz(r.voz) || 'feminina') : opcoes.vozGenero;
    tomVoz = generoReal === opcoes.vozGenero ? 1 : (opcoes.vozGenero === 'masculina' ? 0.7 : 1.25);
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
      if (speechSynthesis.paused) speechSynthesis.resume(); // iPhone às vezes fica "pausado"
      u.lang = 'pt-BR';
      if (vozPt) u.voice = vozPt;
      u.rate = VELOCIDADES[opcoes.vozVelocidade];
      u.pitch = tomVoz;
      u.volume = 1;
      // No iPhone a voz às vezes "rouba" o canal dos bipes: religamos ao terminar
      u.onend = religar;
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
      religar();
    }
  });

  window.Sinais = {
    opcoes: opcoes,
    mudarOpcao: function (nome, valor) {
      opcoes[nome] = valor; salvarOpcoes();
      if (nome === 'voz' && !valor) calar();
      // Religar a voz: falar já, dentro do toque, destrava o leitor de voz do iPhone
      if (nome === 'voz' && valor) falar('Voz ligada');
      if (nome === 'vozGenero') escolherVoz();
    },
    vozPara: vozPara,
    vozAtual: function () { return vozPt; },
    reativarSom: reativarSom,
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
