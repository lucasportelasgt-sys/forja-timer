/*
 * montar.js — tela "Montar treino".
 *
 * Como funciona:
 *  - o treino que está sendo montado fica em `treino`;
 *  - toda mudança de estrutura (adicionar, apagar, mover) redesenha a tela;
 *  - mudança de valor (tempo, nome) só atualiza os totais, para não
 *    tirar o cursor do campo que a pessoa está digitando;
 *  - o rascunho é salvo no celular a cada mudança.
 */
(function () {
  'use strict';

  const M = window.Modelo;
  const CHAVE_RASCUNHO = 'portela-timer:rascunho';
  const PASSO = 5; // botões + e − andam de 5 em 5 segundos

  const A = window.Armazenamento;
  const app = document.getElementById('v-montar');
  let treino = carregarRascunho();

  // ---------- Guardar e carregar ----------
  function carregarRascunho() {
    try {
      const salvo = localStorage.getItem(CHAVE_RASCUNHO);
      if (salvo) return M.normalizar(JSON.parse(salvo));
    } catch (e) { /* rascunho estragado: começa um novo */ }
    return M.novoTreino();
  }
  function salvarRascunho() {
    try { localStorage.setItem(CHAVE_RASCUNHO, JSON.stringify(treino)); } catch (e) { /* sem espaço */ }
  }

  // ---------- Pedacinhos de HTML ----------
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // Controle "− 0:40 +". `alvo` diz qual número ele muda.
  function controleTempo(alvo, valor, rotulo) {
    return '<span class="tempo">' +
      '<button type="button" data-acao="menos" data-alvo="' + alvo + '" aria-label="Diminuir ' + esc(rotulo) + ' em 5 segundos">−</button>' +
      '<input class="campo-tempo" type="text" inputmode="decimal" autocomplete="off" data-alvo="' + alvo + '" value="' + M.mmss(valor) + '" aria-label="' + esc(rotulo) + ' (minutos:segundos)">' +
      '<button type="button" data-acao="mais" data-alvo="' + alvo + '" aria-label="Aumentar ' + esc(rotulo) + ' em 5 segundos">+</button>' +
      '</span>';
  }

  function acoes(tipo, b, e, total, idx) {
    const d = ' data-b="' + b + '"' + (e != null ? ' data-e="' + e + '"' : '');
    const nome = tipo === 'ex' ? 'exercício' : 'bloco';
    return '<span class="acoes">' +
      (idx > 0 ? '<button type="button" data-acao="subir-' + tipo + '"' + d + ' aria-label="Subir ' + nome + '">↑</button>' : '') +
      (idx < total - 1 ? '<button type="button" data-acao="descer-' + tipo + '"' + d + ' aria-label="Descer ' + nome + '">↓</button>' : '') +
      '<button type="button" data-acao="duplicar-' + tipo + '"' + d + ' aria-label="Duplicar ' + nome + '">⧉</button>' +
      '<button type="button" class="apagar" data-acao="apagar-' + tipo + '"' + d + ' aria-label="Apagar ' + nome + '">🗑</button>' +
      '</span>';
  }

  // ---------- Desenhar a tela ----------
  function desenhar() {
    let h = '';

    h += '<section class="cartao">' +
      '<div class="salvar-linha">' +
        '<span id="status-salvo" class="status-salvo"></span>' +
        '<button type="button" class="botao-peq" data-acao="compartilhar">↗ Compartilhar</button>' +
        '<button type="button" class="botao-peq forte" data-acao="salvar">💾 Salvar</button>' +
      '</div>' +
      '<label class="rotulo" for="nome-treino">Nome do treino</label>' +
      '<input id="nome-treino" class="campo-nome" data-campo="nome" value="' + esc(treino.nome) + '" maxlength="80">' +
      '<div class="linha" style="margin-top:12px">' +
        '<span><span class="rotulo" style="color:#A07800">Tempo para iniciar</span><br><span class="nota">contagem antes do 1º exercício</span></span>' +
        controleTempo('iniciar', treino.iniciar, 'Tempo para iniciar') +
      '</div>' +
      '<div class="linha" style="margin-top:12px"><span class="rotulo">Sinais</span>' + window.Treinar.htmlOpcoes(false) + '</div>' +
      '</section>';

    treino.blocos.forEach(function (bloco, b) {
      const nb = treino.blocos.length;
      h += '<section class="cartao bloco">' +
        '<div class="bloco-topo">' +
          '<span class="bloco-letra">' + M.letra(b) + '</span>' +
          '<input class="campo-nome" data-campo="bloco-nome" data-b="' + b + '" value="' + esc(bloco.nome) + '" maxlength="60" aria-label="Nome do bloco">' +
          acoes('bloco', b, null, nb, b) +
        '</div>' +
        '<div class="bloco-tempo" data-tempo-bloco="' + b + '"></div>';

      bloco.exercicios.forEach(function (ex, e) {
        const ne = bloco.exercicios.length;
        const ultimo = e === ne - 1;
        h += '<div class="exercicio">' +
          '<div class="ex-topo">' +
            '<span class="ex-num">' + (e + 1) + '</span>' +
            '<input class="campo-ex" data-campo="ex-nome" data-b="' + b + '" data-e="' + e + '" value="' + esc(ex.nome) + '" placeholder="Exercício ' + (e + 1) + ' (ex.: Agachamento)" maxlength="60" aria-label="Nome do exercício ' + (e + 1) + '">' +
            acoes('ex', b, e, ne, e) +
          '</div>' +
          '<div class="ex-tempos">' +
            '<div><span class="rotulo exec">Execução</span>' + controleTempo('exec:' + b + ':' + e, ex.execucao, 'Execução') + '</div>' +
            (ultimo
              ? '<div class="nota">Último exercício: depois dele vem o <b>descanso entre passagens</b>, não a transição.</div>'
              : '<div><span class="rotulo trans">Transição</span>' + controleTempo('trans:' + b + ':' + e, ex.transicao, 'Transição') + '</div>') +
          '</div>' +
        '</div>';
      });

      h += '<button type="button" class="botao-add" data-acao="add-ex" data-b="' + b + '">+ Exercício</button>' +
        '<div class="config-bloco">' +
          '<div class="linha">' +
            '<span class="rotulo">Repetições (passagens)</span>' +
            '<span class="passos">' +
              '<button type="button" data-acao="passagens-menos" data-b="' + b + '" aria-label="Menos passagens">−</button>' +
              '<span class="valor">' + bloco.passagens + '</span>' +
              '<button type="button" data-acao="passagens-mais" data-b="' + b + '" aria-label="Mais passagens">+</button>' +
            '</span>' +
          '</div>' +
          (bloco.passagens > 1
            ? '<div class="linha"><span class="rotulo desc">Descanso entre passagens</span>' + controleTempo('descp:' + b, bloco.descansoPassagens, 'Descanso entre passagens') + '</div>'
            : '<div class="nota">Com 1 passagem não há descanso entre passagens.</div>') +
        '</div>' +
      '</section>';

      if (b < nb - 1) {
        h += '<div class="entre-blocos">' +
          '<span class="rotulo">Descanso entre ' + esc(M.letra(b)) + ' e ' + esc(M.letra(b + 1)) + '</span>' +
          controleTempo('descb:' + b, bloco.descansoDepois, 'Descanso entre blocos') +
        '</div>';
      }
    });

    h += '<button type="button" class="botao-add bloco-add" data-acao="add-bloco">+ Bloco</button>';

    h += '<div class="barra-total"><div class="dentro">' +
      '<div><div class="total-rotulo">Tempo total</div><div class="total-valor" id="total">0:00</div><div class="total-ext" id="total-ext"></div></div>' +
      '<span class="espaco"></span>' +
      '<button type="button" class="botao" data-acao="ver-sequencia">Sequência</button>' +
      '<button type="button" class="botao principal" data-acao="iniciar">▶ Iniciar</button>' +
    '</div></div>';

    app.innerHTML = h;
    atualizarTotais();
  }

  function atualizarTotais() {
    const salvo = A.estaSalvo(treino);
    const st = document.getElementById('status-salvo');
    if (st) {
      st.textContent = salvo ? '✓ Salvo' : (A.buscar(treino.id) ? '● Alterações não salvas' : '● Ainda não salvo');
      st.classList.toggle('pendente', !salvo);
    }
    if (window.App) window.App.atualizarAbas();
    const total = M.tempoTotal(treino);
    document.getElementById('total').textContent = M.mmss(total);
    document.getElementById('total-ext').textContent = M.porExtenso(total);
    treino.blocos.forEach(function (bloco, b) {
      const el = app.querySelector('[data-tempo-bloco="' + b + '"]');
      if (!el) return;
      const nEx = bloco.exercicios.length;
      el.textContent = nEx + (nEx === 1 ? ' exercício' : ' exercícios') + ' × ' + bloco.passagens +
        (bloco.passagens === 1 ? ' passagem' : ' passagens') + ' · ' + M.mmss(M.tempoBloco(treino, b));
    });
  }

  // "mexido" = a pessoa editou algo desde que abriu ou salvou este treino
  function marcarMexido(sim) {
    try { localStorage.setItem(CHAVE_RASCUNHO + ':mexido', sim ? '1' : ''); } catch (e) { /* ignora */ }
  }
  function foiMexido() {
    try { return localStorage.getItem(CHAVE_RASCUNHO + ':mexido') === '1'; } catch (e) { return false; }
  }

  function mudou(redesenhar) {
    marcarMexido(true);
    salvarRascunho();
    if (redesenhar) desenhar(); else atualizarTotais();
  }

  // ---------- Ler e gravar os números pelo "alvo" ----------
  function lerAlvo(alvo) {
    const p = alvo.split(':');
    switch (p[0]) {
      case 'iniciar': return treino.iniciar;
      case 'exec': return treino.blocos[p[1]].exercicios[p[2]].execucao;
      case 'trans': return treino.blocos[p[1]].exercicios[p[2]].transicao;
      case 'descp': return treino.blocos[p[1]].descansoPassagens;
      case 'descb': return treino.blocos[p[1]].descansoDepois;
    }
    return 0;
  }
  function gravarAlvo(alvo, v) {
    v = Math.min(M.MAX_SEG, Math.max(0, v));
    const p = alvo.split(':');
    switch (p[0]) {
      case 'iniciar': treino.iniciar = v; break;
      case 'exec': treino.blocos[p[1]].exercicios[p[2]].execucao = v; break;
      case 'trans': treino.blocos[p[1]].exercicios[p[2]].transicao = v; break;
      case 'descp': treino.blocos[p[1]].descansoPassagens = v; break;
      case 'descb': treino.blocos[p[1]].descansoDepois = v; break;
    }
    return v;
  }

  function mover(lista, de, para) {
    if (para < 0 || para >= lista.length) return;
    const item = lista.splice(de, 1)[0];
    lista.splice(para, 0, item);
  }
  function copia(obj) { return JSON.parse(JSON.stringify(obj)); }

  // ---------- Cliques ----------
  app.addEventListener('click', function (ev) {
    const bt = ev.target.closest('button[data-acao]');
    if (!bt) return;
    const acao = bt.dataset.acao;
    const b = Number(bt.dataset.b);
    const e = Number(bt.dataset.e);
    const bloco = treino.blocos[b];

    switch (acao) {
      case 'mais':
      case 'menos': {
        const alvo = bt.dataset.alvo;
        const atual = lerAlvo(alvo);
        // arredonda para o múltiplo de 5 mais próximo na direção do clique
        let novo = acao === 'mais'
          ? Math.floor(atual / PASSO) * PASSO + PASSO
          : Math.ceil(atual / PASSO) * PASSO - PASSO;
        novo = gravarAlvo(alvo, novo);
        const campo = app.querySelector('input.campo-tempo[data-alvo="' + alvo + '"]');
        if (campo) { campo.value = M.mmss(novo); campo.classList.remove('erro'); }
        return mudou(false);
      }
      case 'passagens-mais': bloco.passagens = Math.min(99, bloco.passagens + 1); return mudou(true);
      case 'passagens-menos': bloco.passagens = Math.max(1, bloco.passagens - 1); return mudou(true);

      case 'add-ex': {
        const anterior = bloco.exercicios[bloco.exercicios.length - 1];
        const novo = M.novoExercicio('');
        if (anterior) { novo.execucao = anterior.execucao; novo.transicao = anterior.transicao; }
        bloco.exercicios.push(novo);
        mudou(true);
        focar('[data-campo="ex-nome"][data-b="' + b + '"][data-e="' + (bloco.exercicios.length - 1) + '"]');
        return;
      }
      case 'subir-ex': mover(bloco.exercicios, e, e - 1); return mudou(true);
      case 'descer-ex': mover(bloco.exercicios, e, e + 1); return mudou(true);
      case 'duplicar-ex': bloco.exercicios.splice(e + 1, 0, copia(bloco.exercicios[e])); aviso('Exercício duplicado'); return mudou(true);
      case 'apagar-ex':
        if (bloco.exercicios.length === 1) return aviso('O bloco precisa de pelo menos 1 exercício');
        bloco.exercicios.splice(e, 1);
        aviso('Exercício apagado');
        return mudou(true);

      case 'add-bloco': {
        const novo = M.novoBloco('Bloco ' + M.letra(treino.blocos.length));
        treino.blocos.push(novo);
        mudou(true);
        window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
        return;
      }
      case 'subir-bloco': mover(treino.blocos, b, b - 1); return mudou(true);
      case 'descer-bloco': mover(treino.blocos, b, b + 1); return mudou(true);
      case 'duplicar-bloco': {
        const c = copia(bloco);
        c.nome = bloco.nome + ' (cópia)';
        treino.blocos.splice(b + 1, 0, c);
        aviso('Bloco duplicado');
        return mudou(true);
      }
      case 'apagar-bloco':
        if (treino.blocos.length === 1) return aviso('O treino precisa de pelo menos 1 bloco');
        if (!confirm('Apagar o bloco "' + bloco.nome + '" e todos os exercícios dele?')) return;
        treino.blocos.splice(b, 1);
        aviso('Bloco apagado');
        return mudou(true);

      case 'ver-sequencia': return mostrarSequencia();
      case 'salvar':
        if (!treino.nome.trim()) { aviso('Dê um nome ao treino antes de salvar'); focar('#nome-treino'); return; }
        if (A.salvar(treino)) aviso('Treino salvo em Meus treinos'); else aviso('Não foi possível salvar: memória do celular cheia');
        return mudou(false);
      case 'compartilhar': return window.Compartilhar.abrir(treino);
      case 'iniciar': return window.Treinar.abrir(treino, function () { window.scrollTo(0, 0); });
    }
  });

  // ---------- Digitação ----------
  app.addEventListener('input', function (ev) {
    const el = ev.target;
    const c = el.dataset.campo;
    if (c === 'nome') { treino.nome = el.value; return mudou(false); }
    if (c === 'bloco-nome') { treino.blocos[el.dataset.b].nome = el.value; return mudou(false); }
    if (c === 'ex-nome') { treino.blocos[el.dataset.b].exercicios[el.dataset.e].nome = el.value; return mudou(false); }
    if (el.classList.contains('campo-tempo')) {
      const v = M.lerTempo(el.value);
      el.classList.toggle('erro', v === null && el.value.trim() !== '');
      if (v !== null) { gravarAlvo(el.dataset.alvo, v); mudou(false); }
    }
  });

  // Ao sair do campo de tempo, mostra o valor arrumado (ex.: "90" vira "1:30")
  app.addEventListener('change', function (ev) {
    const el = ev.target;
    if (!el.classList.contains('campo-tempo')) return;
    const v = M.lerTempo(el.value);
    if (v === null) aviso('Use minutos:segundos, como 1:30, ou só segundos, como 90');
    el.value = M.mmss(lerAlvo(el.dataset.alvo));
    el.classList.remove('erro');
  });

  // Seleciona o texto ao tocar num campo de tempo, para digitar por cima
  app.addEventListener('focusin', function (ev) {
    if (ev.target.classList.contains('campo-tempo')) ev.target.select();
  });

  // ---------- Janela "Ver sequência" ----------
  const NOMES_FASE = { preparacao: 'Preparação', execucao: 'Execução', transicao: 'Transição', descanso: 'Descanso' };

  function mostrarSequencia() {
    const fases = M.montarSequencia(treino);
    const somas = { preparacao: 0, execucao: 0, transicao: 0, descanso: 0 };
    let t = 0;
    let lista = '';
    fases.forEach(function (f) {
      somas[f.tipo] += f.duracao;
      const bloco = treino.blocos[f.bloco];
      let info = 'Bloco ' + M.letra(f.bloco) + ' · passagem ' + f.passagem + ' de ' + bloco.passagens;
      if (f.tipo === 'preparacao') info = 'Antes do 1º exercício';
      if (f.subtipo === 'blocos') info = 'Entre o bloco ' + M.letra(f.bloco) + ' e o ' + M.letra(f.bloco + 1);
      if (f.subtipo === 'passagens') info = 'Entre as passagens ' + f.passagem + ' e ' + (f.passagem + 1);
      lista += '<div class="fase-item">' +
        '<span class="fase-cor c-' + f.tipo + '"></span>' +
        '<div class="fase-txt"><div class="fase-titulo">' + esc(f.tipo === 'execucao' ? f.titulo : NOMES_FASE[f.tipo]) + '</div>' +
        '<div class="fase-info">' + esc(info) + ' · começa em ' + M.mmss(t) + '</div></div>' +
        '<span class="fase-dur">' + M.mmss(f.duracao) + '</span></div>';
      t += f.duracao;
    });

    const fundo = document.createElement('div');
    fundo.className = 'fundo-modal';
    fundo.innerHTML = '<div class="modal" role="dialog" aria-modal="true" aria-label="Sequência do treino">' +
      '<div class="modal-topo"><h2>Sequência · ' + M.mmss(t) + '</h2><button type="button" class="botao" data-fechar>Fechar</button></div>' +
      '<div class="modal-corpo">' +
        '<div class="legenda">' +
          Object.keys(somas).map(function (k) {
            return '<span class="chip c-' + k + '">' + NOMES_FASE[k] + ' ' + M.mmss(somas[k]) + '</span>';
          }).join('') +
        '</div>' + lista +
      '</div></div>';
    fundo.addEventListener('click', function (ev) {
      if (ev.target === fundo || ev.target.hasAttribute('data-fechar')) fundo.remove();
    });
    document.body.appendChild(fundo);
  }

  // ---------- Utilidades ----------
  let tempoAviso;
  function aviso(msg) {
    const el = document.getElementById('aviso');
    el.textContent = msg;
    el.classList.add('mostrar');
    clearTimeout(tempoAviso);
    tempoAviso = setTimeout(function () { el.classList.remove('mostrar'); }, 2200);
  }
  function focar(seletor) {
    const el = app.querySelector(seletor);
    if (el) el.focus();
  }

  window.aviso = aviso;
  window.Montar = {
    // Coloca um treino na montagem (de Meus treinos, de um modelo ou de um link)
    abrir: function (t) {
      treino = M.normalizar(t);
      marcarMexido(false);
      salvarRascunho();
      desenhar();
      window.scrollTo(0, 0);
    },
    atual: function () { return treino; },
    temAlteracoes: function () { return foiMexido() && !A.estaSalvo(treino); },
    desenhar: desenhar
  };

  desenhar();
})();
