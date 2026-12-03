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

  const NOMES_FASE = { preparacao: 'Preparação', execucao: 'Execução', transicao: 'Transição', descanso: 'Descanso' };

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
      '</div>';
  }
  document.addEventListener('click', function (ev) {
    const bt = ev.target.closest('button[data-opcao]');
    if (!bt) return;
    const nome = bt.dataset.opcao;
    S.mudarOpcao(nome, !S.opcoes[nome]);
    document.querySelectorAll('.opcoes').forEach(function (el) {
      el.outerHTML = htmlOpcoes(el.classList.contains('claro'));
    });
  });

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
    desenhar();
  }

  function fechar() {
    clearInterval(intervalo);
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
                   document.visibilityState === 'visible') {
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
  }

  // ---------- Resumo ----------
  function mostrarResumo(completo) {
    naResumo = true;
    clearInterval(intervalo);
    crono.pausar();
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
