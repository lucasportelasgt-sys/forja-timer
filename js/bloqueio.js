/*
 * bloqueio.js — cartão do treino na tela bloqueada.
 *
 * Sites não podem criar widgets. O que eles podem é usar o cartão de
 * "música tocando" do celular (Media Session). Para o celular mostrar esse
 * cartão, precisa haver um áudio tocando: tocamos em loop um som de 20 Hz
 * bem baixinho (o alto-falante do celular não reproduz e o ouvido não escuta).
 *
 * O cartão mostra o exercício, o próximo, a passagem e uma barra com o tempo
 * da fase. Os botões dele pausam, retomam, pulam e voltam.
 *
 * Efeito colateral: como o celular acha que é "música", ele pode pausar
 * outra música que esteja tocando (Spotify etc.). Por isso é uma opção.
 */
(function () {
  'use strict';

  const ms = navigator.mediaSession;
  const suportado = !!ms && typeof window.MediaMetadata === 'function';

  let el = null;          // o elemento <audio> com o som inaudível
  let ativo = false;
  let ultimaChave = '';
  let ultimaPosicao = '';

  // Gera um WAV de 6 s (o Android ignora áudios com menos de 5 s):
  // 8000 amostras/s, 16 bits, onda de 20 Hz com volume mínimo.
  function criarSom() {
    const taxa = 8000, seg = 6, n = taxa * seg;
    const buf = new ArrayBuffer(44 + n * 2);
    const d = new DataView(buf);
    function txt(pos, s) { for (let i = 0; i < s.length; i++) d.setUint8(pos + i, s.charCodeAt(i)); }
    txt(0, 'RIFF'); d.setUint32(4, 36 + n * 2, true); txt(8, 'WAVE');
    txt(12, 'fmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
    d.setUint32(24, taxa, true); d.setUint32(28, taxa * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true);
    txt(36, 'data'); d.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) {
      d.setInt16(44 + i * 2, Math.round(Math.sin(2 * Math.PI * 20 * i / taxa) * 60), true);
    }
    return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
  }

  function elemento() {
    if (!el) {
      el = new Audio();
      el.src = criarSom();
      el.loop = true;
      el.preload = 'auto';
      el.setAttribute('playsinline', '');
    }
    return el;
  }

  // Desenha a "capa" do cartão: o número gigante na cor da fase.
  // É a parte do cartão que mais aparece na tela bloqueada.
  let tela = null;
  function capa(info) {
    try {
      if (!tela) { tela = document.createElement('canvas'); tela.width = tela.height = 512; }
      const c = tela.getContext('2d');
      c.fillStyle = info.cor || '#1D1C21';
      c.fillRect(0, 0, 512, 512);
      c.fillStyle = info.corTexto || '#FFFFFF';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      const fonte = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
      c.font = '800 44px ' + fonte;
      c.fillText((info.rodando ? info.fase : 'PAUSADO').toUpperCase(), 256, 62);
      const n = String(info.numero);
      c.font = '900 ' + (n.length > 2 ? 200 : 330) + 'px ' + fonte;
      c.fillText(n, 256, 280);
      c.font = '700 38px ' + fonte;
      let nome = info.nomeCurto || '';
      while (nome.length > 3 && c.measureText(nome).width > 470) nome = nome.slice(0, -2) + '…';
      c.fillText(nome, 256, 462);
      return tela.toDataURL('image/png');
    } catch (e) { return null; }
  }

  function acao(nome, fn) {
    if (window.TelaBloqueada) window.TelaBloqueada._acoes[nome] = fn;
    try { ms.setActionHandler(nome, fn); } catch (e) { /* ação não suportada */ }
  }

  // Liga o cartão. Precisa ser chamado num toque da pessoa (regra dos celulares).
  // controles = { retomar, pausar, pular, voltar }
  function ligar(controles) {
    if (!suportado) return false;
    ativo = true;
    ultimaChave = ''; ultimaPosicao = '';
    acao('play', controles.retomar);
    acao('pause', controles.pausar);
    acao('nexttrack', controles.pular);
    acao('previoustrack', controles.voltar);
    acao('seekto', null);
    acao('seekforward', null);
    acao('seekbackward', null);
    return true;
  }

  // Chamado a cada redesenho da tela do treino
  // info = { chave, titulo, subtitulo, album, duracao (s), decorrido (s), rodando,
  //          numero (o que está na tela), fase, nomeCurto, cor, corTexto }
  function atualizar(info) {
    if (!ativo) return;
    const a = elemento();
    // o áudio acompanha o relógio: tocando = cartão com "pausar"; parado = "retomar"
    if (info.rodando && a.paused) { const p = a.play(); if (p && p.catch) p.catch(function () {}); }
    if (!info.rodando && !a.paused) a.pause();

    // Atualiza o cartão a cada segundo: o número vai no título e na capa
    const chaveCartao = info.chave + '|' + info.numero;
    if (chaveCartao !== ultimaChave) {
      ultimaChave = chaveCartao;
      const img = capa(info);
      try {
        ms.metadata = new MediaMetadata({
          title: info.numero + ' · ' + info.titulo,
          artist: info.subtitulo,
          album: info.album,
          artwork: img ? [{ src: img, sizes: '512x512', type: 'image/png' }] : [
            { src: 'icones/icone-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'icones/icone-512.png', sizes: '512x512', type: 'image/png' }
          ]
        });
      } catch (e) { /* ignora */ }
    }
    try { ms.playbackState = info.rodando ? 'playing' : 'paused'; } catch (e) { /* ignora */ }

    // A barra do cartão anda sozinha; só reenviamos quando muda o segundo ou o estado
    const pos = info.chave + '|' + Math.floor(info.decorrido) + '|' + info.rodando;
    if (pos !== ultimaPosicao && ms.setPositionState && info.duracao > 0) {
      ultimaPosicao = pos;
      try {
        ms.setPositionState({
          duration: info.duracao,
          position: Math.min(Math.max(info.decorrido, 0), info.duracao),
          playbackRate: 1
        });
      } catch (e) { /* ignora */ }
    }
  }

  function desligar() {
    if (!suportado) return;
    ativo = false;
    if (el) el.pause();
    ['play', 'pause', 'nexttrack', 'previoustrack'].forEach(function (n) { acao(n, null); });
    try { ms.metadata = null; ms.playbackState = 'none'; } catch (e) { /* ignora */ }
    try { if (ms.setPositionState) ms.setPositionState(); } catch (e) { /* ignora */ }
  }

  window.TelaBloqueada = {
    suportado: suportado,
    ligar: ligar,
    atualizar: atualizar,
    desligar: desligar,
    ativo: function () { return ativo; },
    tocando: function () { return !!el && !el.paused; },
    // usado nos testes para simular os botões do cartão
    _acoes: {}
  };
})();
