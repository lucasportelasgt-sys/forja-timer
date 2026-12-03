/*
 * treinos.js — tela "Meus treinos", modelos prontos, compartilhar e
 * receber um treino por link.
 */
(function () {
  'use strict';

  const M = window.Modelo;
  const A = window.Armazenamento;
  const tela = document.getElementById('v-treinos');

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function resumoBlocos(t) {
    return t.blocos.map(function (b) {
      return b.exercicios.length + (b.exercicios.length === 1 ? ' exercício' : ' exercícios') + ' × ' + b.passagens;
    }).join(' + ');
  }

  // ---------- Desenhar ----------
  function desenhar() {
    const lista = A.listar();
    let h = '<div class="titulo-tela"><h1>Meus treinos</h1>' +
      '<button type="button" class="botao principal" data-t="novo">+ Novo treino</button></div>';

    if (!lista.length) {
      h += '<div class="cartao vazio"><b>Monte seu primeiro treino</b><br>' +
        'Toque em "+ Novo treino" ou comece por um modelo abaixo. Depois é só salvar na montagem.</div>';
    }
    lista.forEach(function (t) {
      h += '<div class="cartao treino-item">' +
        '<div class="treino-cab">' +
          '<div class="treino-txt"><div class="treino-nome">' + esc(t.nome) + '</div>' +
          '<div class="treino-info">' + esc(resumoBlocos(t)) + (t.blocos.length > 1 ? ' · ' + t.blocos.length + ' blocos' : '') + '</div></div>' +
          '<div class="treino-tempo">' + M.mmss(M.tempoTotal(t)) + '</div>' +
        '</div>' +
        '<div class="treino-acoes">' +
          '<button type="button" class="bt-treinar" data-t="treinar" data-id="' + t.id + '">▶ Treinar</button>' +
          '<button type="button" data-t="editar" data-id="' + t.id + '">✎ Editar</button>' +
          '<button type="button" data-t="duplicar" data-id="' + t.id + '" aria-label="Duplicar">⧉</button>' +
          '<button type="button" data-t="compartilhar" data-id="' + t.id + '" aria-label="Compartilhar">↗</button>' +
          '<button type="button" class="apagar" data-t="apagar" data-id="' + t.id + '" aria-label="Apagar">🗑</button>' +
        '</div></div>';
    });

    h += '<button type="button" class="botao-add" data-t="colar">📋 Colar link de treino recebido</button>';

    h += '<h2 class="subtitulo">Modelos prontos</h2>' +
      '<p class="nota" style="margin-top:-6px">Abrir um modelo cria uma cópia sua: mude nomes e tempos à vontade e salve.</p>';
    A.MODELOS.forEach(function (m) {
      const t = M.normalizar(m.treino);
      h += '<div class="cartao modelo-item">' +
        '<div class="treino-cab">' +
          '<div class="treino-txt"><div class="treino-nome">' + esc(t.nome) + '</div>' +
          '<div class="treino-info">' + esc(m.descricao) + '</div></div>' +
          '<div class="treino-tempo">' + M.mmss(M.tempoTotal(t)) + '</div>' +
        '</div>' +
        '<div class="treino-acoes">' +
          '<button type="button" class="bt-treinar" data-t="modelo-treinar" data-m="' + m.chave + '">▶ Treinar</button>' +
          '<button type="button" data-t="modelo-editar" data-m="' + m.chave + '">✎ Usar e editar</button>' +
        '</div></div>';
    });

    tela.innerHTML = h;
  }

  // ---------- Levar um treino para a montagem ----------
  function abrirNaMontagem(t) {
    const atual = window.Montar.atual();
    if (atual.id !== t.id && window.Montar.temAlteracoes() &&
        !confirm('O treino "' + atual.nome + '" que está na montagem tem alterações não salvas. Trocar mesmo assim?')) {
      return false;
    }
    window.Montar.abrir(t);
    window.App.irPara('montar');
    return true;
  }

  function treinar(t) {
    window.Treinar.abrir(t, function () { window.App.irPara('treinos'); });
  }

  // ---------- Cliques ----------
  tela.addEventListener('click', function (ev) {
    const bt = ev.target.closest('button[data-t]');
    if (!bt) return;
    const id = bt.dataset.id;
    const t = id ? A.buscar(id) : null;
    switch (bt.dataset.t) {
      case 'novo': {
        const n = M.novoTreino();
        n.nome = 'Novo treino';
        if (abrirNaMontagem(n)) setTimeout(function () {
          const c = document.getElementById('nome-treino');
          if (c) { c.focus(); c.select(); }
        }, 50);
        return;
      }
      case 'treinar': if (t) treinar(t); return;
      case 'editar': if (t) abrirNaMontagem(t); return;
      case 'duplicar': if (A.duplicar(id)) { window.aviso('Treino duplicado'); desenhar(); } return;
      case 'compartilhar': if (t) abrirCompartilhar(t); return;
      case 'apagar':
        if (t && confirm('Apagar o treino "' + t.nome + '"? Não dá para desfazer.')) {
          A.apagar(id);
          window.aviso('Treino apagado');
          desenhar();
          if (window.App) window.App.atualizarAbas();
        }
        return;
      case 'colar': colarLink(); return;
      case 'modelo-treinar': treinar(A.deModelo(bt.dataset.m)); return;
      case 'modelo-editar': abrirNaMontagem(A.deModelo(bt.dataset.m)); return;
    }
  });

  // ---------- Compartilhar ----------
  function janela(html, aoClicar) {
    const fundo = document.createElement('div');
    fundo.className = 'fundo-modal';
    fundo.innerHTML = '<div class="modal" role="dialog" aria-modal="true">' + html + '</div>';
    fundo.addEventListener('click', function (ev) {
      if (ev.target === fundo || ev.target.closest('[data-fechar]')) { fundo.remove(); return; }
      if (aoClicar) aoClicar(ev, function () { fundo.remove(); });
    });
    document.body.appendChild(fundo);
    return fundo;
  }

  async function copiar(texto) {
    try { await navigator.clipboard.writeText(texto); return true; } catch (e) { /* tenta o jeito antigo */ }
    const area = document.createElement('textarea');
    area.value = texto;
    area.style.position = 'fixed'; area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    area.remove();
    return ok;
  }

  function abrirCompartilhar(treino) {
    const t = M.normalizar(treino);
    const link = A.gerarLink(t);
    const texto = A.textoWhatsApp(t);
    const temShare = !!navigator.share;
    const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) || location.protocol === 'file:';
    janela(
      '<div class="modal-topo"><h2>Compartilhar</h2><button type="button" class="botao" data-fechar>Fechar</button></div>' +
      '<div class="modal-corpo">' +
        '<p><b>' + esc(t.nome) + '</b> · ' + M.mmss(M.tempoTotal(t)) + '</p>' +
        '<p class="nota">Quem abrir o link vê o treino já montado no timer e pode salvar no próprio celular.</p>' +
        (local ? '<p class="alerta">Este link ainda aponta para o seu computador e só vai funcionar no celular do aluno depois que o app for publicado (Etapa 4).</p>' : '') +
        '<div class="compartilhar-botoes">' +
          '<a class="botao zap" href="https://wa.me/?text=' + encodeURIComponent(texto) + '" target="_blank" rel="noopener">Enviar no WhatsApp</a>' +
          (temShare ? '<button type="button" class="botao" data-c="share">Compartilhar…</button>' : '') +
          '<button type="button" class="botao" data-c="texto">Copiar texto</button>' +
          '<button type="button" class="botao" data-c="link">Copiar só o link</button>' +
        '</div>' +
        '<details class="previa"><summary>Ver a mensagem</summary><pre>' + esc(texto) + '</pre></details>' +
      '</div>',
      async function (ev) {
        const b = ev.target.closest('[data-c]');
        if (!b) return;
        if (b.dataset.c === 'share') {
          try { await navigator.share({ title: t.nome, text: texto }); } catch (e) { /* cancelou */ }
        } else {
          const ok = await copiar(b.dataset.c === 'texto' ? texto : link);
          window.aviso(ok ? (b.dataset.c === 'texto' ? 'Texto copiado. Cole no WhatsApp' : 'Link copiado') : 'Não deu para copiar');
        }
      }
    );
  }

  // ---------- Receber um treino por link ----------
  function verificarLink() {
    const recebido = A.lerLink(location.hash);
    if (!recebido) return false;
    // tira o treino do endereço, para não abrir de novo ao recarregar
    history.replaceState(null, '', location.pathname + location.search);
    return mostrarRecebido(recebido, location.href.split('#')[0] + location.hash);
  }

  // Colar um link (para quem instalou o app: o link do WhatsApp abre no navegador)
  function colarLink() {
    const texto = prompt('Cole aqui o link (ou a mensagem inteira) do treino que você recebeu:');
    if (!texto) return;
    const recebido = A.lerLink(texto);
    if (!recebido) { window.aviso('Não achei um treino nesse texto'); return; }
    mostrarRecebido(recebido, null);
  }

  function mostrarRecebido(recebido, link) {
    if (recebido.erro) { window.aviso('Este link de treino está incompleto ou estragado'); return false; }
    const t = recebido;
    // iPhone fora do app instalado: avisa como levar o treino para dentro do app
    const iphoneNoSafari = /iPhone|iPad|iPod/.test(navigator.userAgent) && !navigator.standalone;
    const linkDeVolta = A.gerarLink(t);
    janela(
      '<div class="modal-topo"><h2>Treino recebido</h2><button type="button" class="botao" data-fechar>Fechar</button></div>' +
      '<div class="modal-corpo">' +
        '<div class="recebido-nome">' + esc(t.nome) + '</div>' +
        '<div class="recebido-tempo">' + M.mmss(M.tempoTotal(t)) + ' <span>(' + M.porExtenso(M.tempoTotal(t)) + ')</span></div>' +
        t.blocos.map(function (b, i) {
          return '<div class="recebido-bloco"><b>' + (t.blocos.length > 1 ? M.letra(i) + ' · ' : '') + esc(b.nome) + '</b> · ' + b.passagens + (b.passagens === 1 ? ' passagem' : ' passagens') + '<br>' +
            b.exercicios.map(function (e, j) { return esc(M.nomeExercicio(e, j)) + ' ' + M.mmss(e.execucao); }).join(' · ') + '</div>';
        }).join('') +
        '<div class="compartilhar-botoes">' +
          '<button type="button" class="botao principal" data-r="treinar">▶ Treinar agora</button>' +
          '<button type="button" class="botao" data-r="salvar">💾 Salvar em Meus treinos</button>' +
          '<button type="button" class="botao" data-r="editar">✎ Abrir na montagem</button>' +
        '</div>' +
        (iphoneNoSafari
          ? '<p class="nota">Instalou o Forja Timer na tela de início? No iPhone, links abrem no Safari. ' +
            'Para guardar o treino dentro do app, copie o link, abra o app e toque em "Colar link de treino recebido".</p>' +
            '<button type="button" class="botao-peq" data-r="copiar">Copiar link</button>'
          : '') +
      '</div>',
      function (ev, fechar) {
        const b = ev.target.closest('[data-r]');
        if (!b) return;
        if (b.dataset.r === 'treinar') { fechar(); treinar(t); }
        if (b.dataset.r === 'salvar') {
          A.salvar(t); fechar(); desenhar(); window.App.irPara('treinos');
          window.aviso('Treino salvo em Meus treinos');
        }
        if (b.dataset.r === 'editar') { if (abrirNaMontagem(t)) fechar(); }
        if (b.dataset.r === 'copiar') {
          copiar(link || linkDeVolta).then(function (ok) { window.aviso(ok ? 'Link copiado' : 'Não deu para copiar'); });
        }
      }
    );
    return true;
  }

  window.Compartilhar = { abrir: abrirCompartilhar };
  window.Treinos = { desenhar: desenhar, verificarLink: verificarLink };
})();
