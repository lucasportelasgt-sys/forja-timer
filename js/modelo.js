/*
 * modelo.js — o "cérebro" do timer.
 *
 * Aqui ficam:
 *  - o formato do treino (JSON) que o app salva e compartilha;
 *  - a função que transforma o treino na sequência de fases
 *    (preparação, execução, transição, descanso);
 *  - o cálculo do tempo total.
 *
 * Não tem nada de tela aqui, só regras. Assim dá para conferir as contas
 * separadamente (veja testes.html).
 */
(function () {
  'use strict';

  const FORMATO = 'portela-timer';
  const VERSAO = 1;

  // Limite de cada tempo: 99:59
  const MAX_SEG = 99 * 60 + 59;

  function novoId() {
    return 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function novoExercicio(nome) {
    return { nome: nome || '', execucao: 40, transicao: 15 };
  }

  function novoBloco(nome) {
    return {
      nome: nome || 'Bloco A',
      exercicios: [novoExercicio('Exercício 1')],
      passagens: 3,
      descansoPassagens: 60,
      descansoDepois: 60 // descanso entre este bloco e o próximo
    };
  }

  function novoTreino() {
    return {
      formato: FORMATO,
      versao: VERSAO,
      id: novoId(),
      nome: 'Meu treino',
      iniciar: 10,
      blocos: [novoBloco('Bloco A')]
    };
  }

  // ---------- Conferência e conserto do JSON ----------
  // Recebe qualquer coisa (por exemplo, vinda de um link) e devolve
  // um treino válido, com números inteiros dentro dos limites.
  function segundos(v, padrao) {
    const n = Math.round(Number(v));
    if (!Number.isFinite(n)) return padrao;
    return Math.min(MAX_SEG, Math.max(0, n));
  }

  function normalizar(entrada) {
    const t = entrada && typeof entrada === 'object' ? entrada : {};
    const blocos = Array.isArray(t.blocos) && t.blocos.length ? t.blocos : [novoBloco()];
    return {
      formato: FORMATO,
      versao: VERSAO,
      id: typeof t.id === 'string' && t.id ? t.id : novoId(),
      nome: String(t.nome || 'Meu treino').slice(0, 80),
      iniciar: segundos(t.iniciar, 10),
      blocos: blocos.map(function (b, i) {
        const exs = Array.isArray(b && b.exercicios) && b.exercicios.length ? b.exercicios : [novoExercicio()];
        return {
          nome: String((b && b.nome) || 'Bloco ' + letra(i)).slice(0, 60),
          exercicios: exs.map(function (e) {
            return {
              nome: String((e && e.nome) || '').slice(0, 60),
              execucao: segundos(e && e.execucao, 40),
              transicao: segundos(e && e.transicao, 0)
            };
          }),
          passagens: Math.min(99, Math.max(1, Math.round(Number(b && b.passagens)) || 1)),
          descansoPassagens: segundos(b && b.descansoPassagens, 0),
          descansoDepois: segundos(b && b.descansoDepois, 0)
        };
      })
    };
  }

  function letra(i) {
    return String.fromCharCode(65 + (i % 26)); // A, B, C...
  }

  function nomeExercicio(ex, i) {
    return (ex.nome && ex.nome.trim()) || 'Exercício ' + (i + 1);
  }

  // ---------- A sequência de fases ----------
  // Regras:
  //  1. "Tempo para iniciar" só antes do primeiro bloco.
  //  2. Entre exercícios da mesma passagem: transição do exercício.
  //  3. Depois do último exercício da passagem: descanso entre passagens
  //     (e não a transição).
  //  4. A última passagem não tem descanso: vai para o descanso entre
  //     blocos (se houver próximo bloco) ou encerra.
  //  5. Fases com 0 segundos são puladas.
  function montarSequencia(treino) {
    const t = normalizar(treino);
    const fases = [];
    const totalBlocos = t.blocos.length;

    function add(f) {
      if (f.duracao > 0) fases.push(f);
    }

    t.blocos.forEach(function (bloco, bi) {
      const exs = bloco.exercicios;
      const primeiroNome = nomeExercicio(exs[0], 0);

      if (bi === 0) {
        add({ tipo: 'preparacao', duracao: t.iniciar, bloco: bi, passagem: 1, exercicio: -1,
              titulo: 'Prepare-se', proximo: primeiroNome });
      }

      for (let p = 1; p <= bloco.passagens; p++) {
        const ultimaPassagem = p === bloco.passagens;
        exs.forEach(function (ex, ei) {
          const ultimoEx = ei === exs.length - 1;
          add({ tipo: 'execucao', duracao: ex.execucao, bloco: bi, passagem: p, exercicio: ei,
                titulo: nomeExercicio(ex, ei),
                proximo: proximoNome(t, bi, p, ei) });

          if (!ultimoEx) {
            add({ tipo: 'transicao', duracao: ex.transicao, bloco: bi, passagem: p, exercicio: ei,
                  titulo: 'Transição', proximo: nomeExercicio(exs[ei + 1], ei + 1) });
          } else if (!ultimaPassagem) {
            add({ tipo: 'descanso', duracao: bloco.descansoPassagens, bloco: bi, passagem: p, exercicio: ei,
                  titulo: 'Descanso', subtipo: 'passagens', proximo: primeiroNome });
          } else if (bi < totalBlocos - 1) {
            const prox = t.blocos[bi + 1];
            add({ tipo: 'descanso', duracao: bloco.descansoDepois, bloco: bi, passagem: p, exercicio: ei,
                  titulo: 'Descanso', subtipo: 'blocos', proximo: nomeExercicio(prox.exercicios[0], 0) });
          }
        });
      }
    });
    return fases;
  }

  // Nome do exercício que vem depois do exercício (bi, p, ei)
  function proximoNome(t, bi, p, ei) {
    const bloco = t.blocos[bi];
    if (ei < bloco.exercicios.length - 1) return nomeExercicio(bloco.exercicios[ei + 1], ei + 1);
    if (p < bloco.passagens) return nomeExercicio(bloco.exercicios[0], 0);
    if (bi < t.blocos.length - 1) return nomeExercicio(t.blocos[bi + 1].exercicios[0], 0);
    return '';
  }

  function tempoTotal(treino) {
    return montarSequencia(treino).reduce(function (s, f) { return s + f.duracao; }, 0);
  }

  function tempoBloco(treino, bi) {
    return montarSequencia(treino)
      .filter(function (f) { return f.bloco === bi && f.tipo !== 'preparacao' && !(f.subtipo === 'blocos'); })
      .reduce(function (s, f) { return s + f.duracao; }, 0);
  }

  // ---------- Formatação de tempo ----------
  // 580 -> "9:40"   |   65 -> "1:05"   |   5 -> "0:05"
  function mmss(seg) {
    seg = Math.max(0, Math.round(seg));
    const m = Math.floor(seg / 60);
    const s = seg % 60;
    return m + ':' + String(s).padStart(2, '0');
  }

  // 580 -> "9 min 40 s"
  function porExtenso(seg) {
    seg = Math.max(0, Math.round(seg));
    const h = Math.floor(seg / 3600);
    const m = Math.floor((seg % 3600) / 60);
    const s = seg % 60;
    const partes = [];
    if (h) partes.push(h + ' h');
    if (m) partes.push(m + ' min');
    if (s || !partes.length) partes.push(s + ' s');
    return partes.join(' ');
  }

  // Lê o que a pessoa digitou: "1:30", "1.30", "90" (segundos), "2m", "45s"
  function lerTempo(texto) {
    const t = String(texto || '').trim().toLowerCase().replace(',', '.');
    if (!t) return null;
    let m;
    if ((m = t.match(/^(\d{1,2})\s*[:.]\s*(\d{1,2})$/))) {
      return Math.min(MAX_SEG, Number(m[1]) * 60 + Math.min(59, Number(m[2])));
    }
    if ((m = t.match(/^(\d{1,2})\s*m(in)?\s*(\d{1,2})?\s*s?$/))) {
      return Math.min(MAX_SEG, Number(m[1]) * 60 + Math.min(59, Number(m[3] || 0)));
    }
    if ((m = t.match(/^(\d{1,4})\s*s?$/))) {
      return Math.min(MAX_SEG, Number(m[1]));
    }
    return null;
  }

  window.Modelo = {
    FORMATO: FORMATO,
    VERSAO: VERSAO,
    MAX_SEG: MAX_SEG,
    novoId: novoId,
    novoTreino: novoTreino,
    novoBloco: novoBloco,
    novoExercicio: novoExercicio,
    normalizar: normalizar,
    montarSequencia: montarSequencia,
    tempoTotal: tempoTotal,
    tempoBloco: tempoBloco,
    nomeExercicio: nomeExercicio,
    letra: letra,
    mmss: mmss,
    porExtenso: porExtenso,
    lerTempo: lerTempo
  };
})();
