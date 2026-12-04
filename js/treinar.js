/*
 * treinar.js — tela do treino (o timer rodando) e tela de resumo.
 *
 * A cada 100 ms pergunta ao relógio "em que fase estamos e quanto falta?"
 * e redesenha. Os sinais (bipe, som de troca, voz) disparam quando o
 * número da tela muda ou quando a fase muda.
 */
(function () {
  'use strict';

  const M = window.Modelo;
  const S = window.Sinais;
  const TB = window.TelaBloqueada;

  const NOMES_FASE = { preparacao: 'Preparação', execucao: 'Execução', transicao: 'Transição', descanso: 'Descanso' };
  const CORES_FASE = { preparacao: '#FFB627', execucao: '#12A150', transicao: '#1E7BD6', descanso: '#7B4DD6' };

  let tela = null;        // elemento da tela cheia
  let treino = null;
  let fases = [];
  let crono = null;
  let intervalo = null;
  let ultimoIndice = -1;
  let ultimoSeg = null;
  let aoSair = null;      // função chamada ao voltar para a montagem
  let naResumo = false;

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // ---------- Botões de som / voz / vibração (usados aqui e na montagem) ----------
  function htmlOpcoes(claro) {
    const o = S.opcoes;
    function bt(nome, ligado, iconeOn, iconeOff, texto) {
      return '<button type="button" class="opcao' + (ligado ? ' ligada' : '') + '" data-opcao="' + nome + '" aria-pressed="' + ligado + '" aria-label="' + texto + (ligado ? ' ligado' : ' desligado') + '">' +
        '<span aria-hidden="true">' + (ligado ? iconeOn : iconeOff) + '</span><span class="txt" aria-hidden="true"> ' + texto + '</span></button>';
    }
    return '<div class="opcoes' + (claro ? ' claro' : '') + '">' +
      bt('som', o.som, '🔊', '🔇', 'Som') +
      bt('voz', o.voz, '🗣️', '🤐', 'Voz') +
      (S.temVibracao() ? bt('vibracao', o.vibracao, '📳', '📴', 'Vibrar') : '') +
      (TB.suportado ? bt('bloqueio', o.bloqueio, '🔒', '🔓', 'Tela bloqueada') : '') +
      (claro ? '' : '<button type="button" class="opcao" data-config-voz aria-label="Escolher a voz"><span aria-hidden="true">⚙️</span><span class="txt"> Escolher voz</span></button>') +
      '</div>';
  }

  // ---------- Janela "Escolher voz" ----------
  const NOMES_VELOCIDADE = { devagar: 'Devagar', normal: 'Normal', rapido: 'Rápido' };
  // "Microsoft Maria - Portuguese (Brazil)" → "Maria"; "Luciana (Aprimorada)" → "Luciana (Aprimorada)"
  function nomeVoz(n) {
    const limpo = n.replace(/^(Microsoft|Google|Apple)\s+/i, '')
      .replace(/\s*-\s*Portug.*$/i, '')
      .replace(/\s*\((Brazil|Brasil|Portugal)[^)]*\)\s*$/i, '')
      .replace(/\s*Online\s*\(Natural\)/i, '')
      .trim();
    return limpo || n;
  }
  function abrirEscolherVoz() {
    const fundo = document.createElement('div');
    fundo.className = 'fundo-modal';
    function grupo(nome, nomes, atual) {
      return '<div class="voz-grupo" role="group">' + Object.keys(nomes).map(function (k) {
        return '<button type="button" class="opcao' + (k === atual ? ' ligada' : '') + '" data-voz-' + nome + '="' + k + '" aria-pressed="' + (k === atual) + '">' + nomes[k] + '</button>';
      }).join('') + '</div>';
    }
    function corpo() {
      let lista;
      if (!('speechSynthesis' in window)) {
        lista = '<p class="nota">Este navegador não tem voz.</p>';
      } else if (!S.vozPara('feminina')) {
        lista = '<p class="nota">Não achei voz do Brasil neste celular. Veja a dica abaixo para baixar uma.</p>';
      } else {
        lista = '<div class="voz-lista">' + ['feminina', 'masculina'].map(function (g) {
          const r = S.vozPara(g);
          const sel = S.opcoes.vozGenero === g;
          const detalhe = r.exata ? 'Voz: ' + esc(nomeVoz(r.voz.name)) : 'Este celular não tem voz ' + g + '. Uso a voz ' + esc(nomeVoz(r.voz.name)) + ' com o tom ' + (g === 'masculina' ? 'mais grave' : 'mais agudo') + '.';
          return '<button type="button" class="voz-item' + (sel ? ' ligada' : '') + '" data-voz-genero="' + g + '" aria-pressed="' + sel + '">' +
            '<span class="voz-marca" aria-hidden="true">' + (sel ? '●' : '○') + '</span>' +
            '<span><b>' + (g === 'feminina' ? '👩 Feminina' : '👨 Masculina') + '</b><br><span class="nota">' + detalhe + '</span></span>' +
            '</button>';
        }).join('') + '</div>';
      }
      return '<p class="rotulo">Voz (português do Brasil)</p>' + lista +
        '<p class="rotulo">Velocidade</p>' + grupo('velocidade', NOMES_VELOCIDADE, S.opcoes.vozVelocidade) +
        '<button type="button" class="botao principal voz-ouvir" data-voz-ouvir>▶ Ouvir exemplo</button>' +
        '<p class="nota voz-dica"><b>Falta a voz feminina ou a masculina?</b> As vozes vêm do próprio celular.<br>' +
        '<b>iPhone:</b> Ajustes → Acessibilidade → Conteúdo Falado → Vozes → Português (Brasil). Baixe a Luciana (feminina) e o Felipe (masculina) e abra o app de novo.<br>' +
        '<b>Android:</b> Configurações → busque "Conversão de texto em voz" → engrenagem do mecanismo do Google → Instalar dados de voz → Português (Brasil). Se aparecer só uma voz, o app ajusta o tom para a outra opção.</p>';
    }
    fundo.innerHTML = '<div class="modal" role="dialog" aria-modal="true" aria-label="Escolher a voz">' +
      '<div class="modal-topo"><h2>Voz do treino</h2><button type="button" class="botao" data-fechar>Fechar</button></div>' +
      '<div class="modal-corpo" data-voz-corpo>' + corpo() + '</div></div>';
    function redesenhar() { fundo.querySelector('[data-voz-corpo]').innerHTML = corpo(); }
    function exemplo() {
      const ligada = S.opcoes.voz;
      if (!ligada) S.opcoes.voz = true;   // o exemplo toca mesmo com a voz desligada
      S.falar('Transição. Próximo: agachamento.');
      S.opcoes.voz = ligada;
    }
    fundo.addEventListener('click', function (ev) {
      if (ev.target === fundo || ev.target.closest('[data-fechar]')) { fundo.remove(); return; }
      const b = ev.target.closest('button');
      if (!b) return;
      if (b.dataset.vozGenero) { S.mudarOpcao('vozGenero', b.dataset.vozGenero); redesenhar(); exemplo(); }
      else if (b.dataset.vozVelocidade) { S.mudarOpcao('vozVelocidade', b.dataset.vozVelocidade); redesenhar(); exemplo(); }
      else if (b.hasAttribute('data-voz-ouvir')) exemplo();
    });
    // As vozes às vezes chegam um pouco depois de abrir o app
    if ('speechSynthesis' in window && speechSynthesis.addEventListener) {
      const aoMudar = function () { if (fundo.isConnected) redesenhar(); else speechSynthesis.removeEventListener('voiceschanged', aoMudar); };
      speechSynthesis.addEventListener('voiceschanged', aoMudar);
    }
    document.body.appendChild(fundo);
  }

  document.addEventListener('click', function (ev) {
    if (ev.target.closest('button[data-config-voz]')) { abrirEscolherVoz(); return; }
    const bt = ev.target.closest('button[data-opcao]');
    if (!bt) return;
    const nome = bt.dataset.opcao;
    S.mudarOpcao(nome, !S.opcoes[nome]);
    document.querySelectorAll('.opcoes').forEach(function (el) {
      el.outerHTML = htmlOpcoes(el.classList.contains('claro'));
    });
    if (nome === 'bloqueio') {
      if (S.opcoes.bloqueio && window.aviso) window.aviso('Cartão na tela bloqueada ligado. Pode pausar outra música que estiver tocando.');
      sincronizarBloqueio();
    }
  });

  // ---------- Cartão na tela bloqueada ----------
  function sincronizarBloqueio() {
    if (!tela || naResumo) return;
    if (S.opcoes.bloqueio) {
      TB.ligar({
        retomar: function () { if (!naResumo && !crono.rodando()) { crono.iniciar(); S.reativarSom(); desenhar(); } },
        pausar: function () { if (!naResumo && crono.rodando()) { crono.pausar(); S.calar(); desenhar(); } },
        pular: function () { if (!naResumo) { crono.pular(); desenhar(); } },
        voltar: function () { if (!naResumo) { crono.voltar(); desenhar(); } }
      });
      desenhar();
    } else {
      TB.desligar();
    }
  }
  function atualizarBloqueio(e, f, rodando) {
    if (!TB.ativo()) return;
    const bloco = treino.blocos[f.bloco];
    const titulo = f.tipo === 'execucao' ? f.titulo : (f.tipo === 'preparacao' ? 'Prepare-se' : NOMES_FASE[f.tipo]);
    TB.atualizar({
      chave: e.indice + '|' + rodando,
      titulo: titulo,
      subtitulo: NOMES_FASE[f.tipo] + ' · ' + (f.proximo ? 'Próximo: ' + f.proximo : 'Último exercício!'),
      album: 'Passagem ' + f.passagem + ' de ' + bloco.passagens + ' · Forja Timer',
      duracao: f.duracao,
      decorrido: f.duracao - e.restanteFase / 1000,
      rodando: rodando,
      numero: numeroTela(e.segundoTela),
      fase: NOMES_FASE[f.tipo],
      nomeCurto: f.tipo === 'execucao' ? f.titulo : (f.proximo ? 'Próximo: ' + f.proximo : ''),
      cor: CORES_FASE[f.tipo],
      corTexto: f.tipo === 'preparacao' ? '#2B1F00' : '#FFFFFF'
    });
  }

  // ---------- Frases da voz ----------
  function frase(f) {
    const bloco = treino.blocos[f.bloco];
    switch (f.tipo) {
      case 'preparacao':
        return 'Prepare-se. Primeiro: ' + f.proximo;
      case 'execucao': {
        let pre = '';
        if (f.exercicio === 0 && f.passagem === 1 && f.bloco > 0) pre += bloco.nome + '. ';
        if (f.exercicio === 0 && f.passagem === bloco.passagens && bloco.passagens > 1) pre += 'Última passagem. ';
        return pre + 'Vai!';
      }
      case 'transicao':
        return 'Transição. Próximo: ' + f.proximo;
      case 'descanso':
        return 'Descanso.' + (f.proximo ? ' Próximo: ' + f.proximo : '');
    }
    return '';
  }

  // ---------- Abrir a tela ----------
  function abrir(t, fecharCallback) {
    treino = M.normalizar(t);
    fases = M.montarSequencia(treino);
    aoSair = fecharCallback;
    if (!fases.length) { alert('Este treino não tem nenhum tempo. Coloque pelo menos um tempo de execução.'); return; }
    crono = new window.Cronometro(fases);
    ultimoIndice = -1;
    ultimoSeg = null;

    tela = document.createElement('div');
    tela.className = 'tela-treino';
    tela.innerHTML =
      '<div class="tt-topo">' +
        '<div class="tt-onde"><div class="tt-bloco" data-v="bloco"></div><div class="tt-passagem" data-v="passagem"></div></div>' +
        htmlOpcoes(true) +
      '</div>' +
      '<div class="tt-legenda">' +
        Object.keys(NOMES_FASE).map(function (k) { return '<span class="tt-chip" data-chip="' + k + '">' + NOMES_FASE[k] + '</span>'; }).join('') +
      '</div>' +
      '<div class="tt-centro">' +
        '<div class="tt-fase" data-v="fase"></div>' +
        '<div class="tt-nome" data-v="nome"></div>' +
        '<div class="tt-numero" data-v="numero" aria-live="off"></div>' +
        '<div class="tt-proximo" data-v="proximo"></div>' +
        '<div class="tt-pausado" data-v="pausado">PAUSADO</div>' +
      '</div>' +
      '<div class="tt-baixo">' +
        '<div class="tt-barra"><div class="tt-barra-cheia" data-v="barra"></div></div>' +
        '<div class="tt-info"><span>Restante <b data-v="restante"></b></span><span data-v="contador"></span></div>' +
        '<div class="tt-botoes">' +
          '<button type="button" class="tt-bt" data-tt="voltar" aria-label="Voltar"><span>⏮</span><small>Voltar</small></button>' +
          '<button type="button" class="tt-bt tt-principal" data-tt="principal"><span data-v="icone">▶</span><small data-v="rotulo">Iniciar</small></button>' +
          '<button type="button" class="tt-bt" data-tt="pular" aria-label="Pular"><span>⏭</span><small>Pular</small></button>' +
        '</div>' +
        '<button type="button" class="tt-encerrar" data-tt="encerrar">✕ Encerrar</button>' +
      '</div>';
    document.body.appendChild(tela);
    document.body.classList.add('treinando');
    tela.addEventListener('click', cliqueTela);

    naResumo = false;
    S.manterTelaAcesa(true);
    if (!(history.state && history.state.portela === 'treino')) history.pushState({ portela: 'treino' }, '');
    window.addEventListener('popstate', voltarDoCelular);
    document.addEventListener('visibilitychange', desenhar);

    intervalo = setInterval(desenhar, 100);
    sincronizarBloqueio();
    desenhar();
  }

  function fechar() {
    clearInterval(intervalo);
    TB.desligar();
    S.calar();
    S.manterTelaAcesa(false);
    window.removeEventListener('popstate', voltarDoCelular);
    document.removeEventListener('visibilitychange', desenhar);
    if (tela) tela.remove();
    tela = null;
    document.body.classList.remove('treinando');
  }

  // Botão "voltar" do Android: não sai sem querer, pergunta antes
  function voltarDoCelular() {
    if (!tela) return;
    if (naResumo) { const f = aoSair; fechar(); if (f) f(); return; }
    history.pushState({ portela: 'treino' }, '');
    pedirEncerrar();
  }

  // ---------- Cliques ----------
  function cliqueTela(ev) {
    S.reativarSom(); // qualquer toque religa o som se o celular tiver cortado
    const bt = ev.target.closest('button[data-tt]');
    if (!bt) return;
    switch (bt.dataset.tt) {
      case 'principal':
        if (crono.rodando()) { crono.pausar(); S.calar(); }
        else {
          crono.iniciar();
          try { S.destravar(); } catch (e) { /* sem som, mas o relógio anda */ }
        }
        break;
      case 'pular': crono.pular(); break;
      case 'voltar': crono.voltar(); break;
      case 'encerrar': pedirEncerrar(); return;
    }
    desenhar();
  }

  function pedirEncerrar() {
    if (document.querySelector('.tt-confirmar')) return;
    const estavaRodando = crono.rodando();
    crono.pausar();
    S.calar();
    desenhar();
    const caixa = document.createElement('div');
    caixa.className = 'fundo-modal tt-confirmar';
    caixa.innerHTML = '<div class="confirmar" role="alertdialog" aria-modal="true" aria-label="Encerrar treino">' +
      '<h2>Encerrar o treino?</h2><p>O tempo feito até aqui vai para o resumo.</p>' +
      '<div class="confirmar-botoes">' +
        '<button type="button" class="botao" data-r="nao">Continuar treinando</button>' +
        '<button type="button" class="botao perigo" data-r="sim">Encerrar</button>' +
      '</div></div>';
    caixa.addEventListener('click', function (ev) {
      const r = ev.target.closest('[data-r]');
      if (!r && ev.target !== caixa) return;
      caixa.remove();
      if (r && r.dataset.r === 'sim') mostrarResumo(false);
      else if (estavaRodando) { crono.iniciar(); desenhar(); }
    });
    document.body.appendChild(caixa);
  }

  // ---------- Desenhar ----------
  function v(nome) { return tela.querySelector('[data-v="' + nome + '"]'); }

  function numeroTela(seg) {
    return seg >= 60 ? M.mmss(seg) : String(seg);
  }

  function desenhar() {
    if (!tela || naResumo) return;
    const e = crono.estado();
    const rodando = crono.rodando();

    if (e.concluido) {
      if (ultimoIndice !== e.indice) {
        try { S.trocaFase('fim'); S.falar('Treino concluído'); } catch (erro) { /* sem som */ }
      }
      ultimoIndice = e.indice;
      mostrarResumo(true);
      return;
    }

    const f = e.fase;
    const bloco = treino.blocos[f.bloco];

    // Sinais: só com o relógio andando
    if (rodando) {
      try {
        if (e.indice !== ultimoIndice) {
          S.trocaFase(f.tipo);
          S.falar(frase(f));
        } else if (e.segundoTela !== ultimoSeg && e.segundoTela >= 1 && e.segundoTela <= 3 &&
                   (document.visibilityState === 'visible' || TB.ativo())) {
          S.bipe();
        }
      } catch (erro) { /* um sinal com problema não pode parar o relógio */ }
      ultimoIndice = e.indice;
      ultimoSeg = e.segundoTela;
    }

    tela.dataset.fase = f.tipo;
    tela.classList.toggle('pausado', !rodando);
    tela.classList.toggle('nao-comecou', crono.comecouEm === null);
    tela.querySelectorAll('[data-chip]').forEach(function (c) {
      c.classList.toggle('ativo', c.dataset.chip === f.tipo);
    });

    v('bloco').textContent = treino.blocos.length > 1 ? 'Bloco ' + M.letra(f.bloco) + ' · ' + bloco.nome : bloco.nome;
    v('passagem').textContent = 'Passagem ' + f.passagem + ' de ' + bloco.passagens;
    v('fase').textContent = NOMES_FASE[f.tipo];
    v('nome').textContent = f.tipo === 'execucao' ? f.titulo : (f.tipo === 'preparacao' ? 'Prepare-se' : NOMES_FASE[f.tipo]);
    const num = numeroTela(e.segundoTela);
    const elNum = v('numero');
    if (elNum.textContent !== num) {
      elNum.textContent = num;
      elNum.classList.toggle('longo', num.length > 2);
    }
    v('proximo').textContent = f.proximo ? 'Próximo: ' + f.proximo : 'Último exercício!';
    v('barra').style.width = (e.progresso * 100).toFixed(2) + '%';
    v('restante').textContent = M.mmss(Math.ceil(e.restanteTotal / 1000));
    v('contador').textContent = 'Fase ' + (e.indice + 1) + ' de ' + fases.length;
    v('icone').textContent = rodando ? '⏸' : '▶';
    v('rotulo').textContent = rodando ? 'Pausar' : (crono.comecouEm === null ? 'Iniciar' : 'Retomar');
    try { atualizarBloqueio(e, f, rodando); } catch (erro) { /* o cartão nunca pode parar o relógio */ }
  }

  // ---------- Resumo ----------
  function mostrarResumo(completo) {
    naResumo = true;
    clearInterval(intervalo);
    crono.pausar();
    TB.desligar();
    const feito = Math.round(crono.tempoTreinado() / 1000);
    const real = crono.comecouEm ? Math.round(((crono.terminouEm || Date.now()) - crono.comecouEm) / 1000) : 0;
    const passagens = crono.passagensConcluidas(treino);
    S.manterTelaAcesa(false);

    tela.dataset.fase = 'resumo';
    tela.innerHTML = '<div class="resumo">' +
      '<div class="resumo-icone">' + (completo ? '🏆' : '💪') + '</div>' +
      '<h1>' + (completo ? 'Treino concluído!' : 'Treino encerrado') + '</h1>' +
      '<div class="resumo-nome">' + esc(treino.nome) + '</div>' +
      '<div class="resumo-grade">' +
        '<div class="resumo-item"><span>Tempo treinado</span><b>' + M.mmss(feito) + '</b><small>previsto: ' + M.mmss(Math.round(crono.total / 1000)) + '</small></div>' +
        '<div class="resumo-item"><span>Do início ao fim</span><b>' + M.mmss(real) + '</b><small>contando as pausas</small></div>' +
      '</div>' +
      '<div class="resumo-passagens"><span>Passagens concluídas</span>' +
        treino.blocos.map(function (b, i) {
          return '<div class="resumo-linha"><span>' + (treino.blocos.length > 1 ? M.letra(i) + ' · ' : '') + esc(b.nome) + '</span><b>' + passagens[i] + ' de ' + b.passagens + '</b></div>';
        }).join('') +
      '</div>' +
      '<div class="resumo-botoes">' +
        '<button type="button" class="botao principal" data-res="denovo">Treinar de novo</button>' +
        '<button type="button" class="botao" data-res="sair">Voltar</button>' +
      '</div></div>';
    tela.onclick = function (ev) {
      const r = ev.target.closest('[data-res]');
      if (!r) return;
      const t = treino;
      fechar();
      if (r.dataset.res === 'denovo') { abrir(t, aoSair); return; }
      // tira do histórico a "página" do treino que criamos ao abrir
      if (history.state && history.state.portela === 'treino') history.back();
      if (aoSair) aoSair();
    };
  }

  window.Treinar = { abrir: abrir, htmlOpcoes: htmlOpcoes };
})();
