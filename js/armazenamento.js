/*
 * armazenamento.js — guardar treinos no celular, modelos prontos e links.
 *
 * Os treinos ficam no próprio aparelho (localStorage), sem login e sem servidor.
 * O link de compartilhamento leva o treino inteiro dentro dele:
 *     https://SEU-SITE/#t=<treino em JSON, codificado>
 * Por isso o aluno abre e o treino já aparece montado, sem precisar de internet
 * para buscar nada. Veja FORMATO-DO-TREINO.md.
 */
(function () {
  'use strict';

  const M = window.Modelo;
  const CHAVE = 'portela-timer:treinos';

  // ---------- Meus treinos ----------
  function listar() {
    try {
      const l = JSON.parse(localStorage.getItem(CHAVE));
      return Array.isArray(l) ? l.map(M.normalizar) : [];
    } catch (e) { return []; }
  }
  function gravarLista(l) {
    localStorage.setItem(CHAVE, JSON.stringify(l));
  }
  function buscar(id) {
    return listar().find(function (t) { return t.id === id; }) || null;
  }
  // Salva (cria ou substitui pelo id). Devolve true se deu certo.
  function salvar(treino) {
    const t = M.normalizar(treino);
    const l = listar();
    const i = l.findIndex(function (x) { return x.id === t.id; });
    if (i >= 0) l[i] = t; else l.unshift(t);
    try { gravarLista(l); return true; } catch (e) { return false; }
  }
  function apagar(id) {
    gravarLista(listar().filter(function (t) { return t.id !== id; }));
  }
  function duplicar(id) {
    const t = buscar(id);
    if (!t) return null;
    const c = JSON.parse(JSON.stringify(t));
    c.id = M.novoId();
    c.nome = t.nome + ' (cópia)';
    const l = listar();
    const i = l.findIndex(function (x) { return x.id === id; });
    l.splice(i + 1, 0, c);
    gravarLista(l);
    return c;
  }
  // Igual ao que está salvo?
  function estaSalvo(treino) {
    const s = buscar(treino.id);
    return !!s && JSON.stringify(s) === JSON.stringify(M.normalizar(treino));
  }

  // ---------- Modelos prontos ----------
  function ex(nome, execucao, transicao) { return { nome: nome, execucao: execucao, transicao: transicao }; }

  const MODELOS = [
    {
      chave: 'tabata',
      descricao: '20 s de esforço máximo, 10 s de descanso, 8 vezes',
      treino: {
        nome: 'Tabata', iniciar: 10,
        blocos: [{ nome: 'Tabata', passagens: 8, descansoPassagens: 10, descansoDepois: 60,
          exercicios: [ex('Exercício', 20, 0)] }]
      }
    },
    {
      chave: 'hiit4020',
      descricao: '8 exercícios de 40 s com 20 s de transição, 2 passagens',
      treino: {
        nome: 'HIIT 40/20', iniciar: 10,
        blocos: [{ nome: 'HIIT 40/20', passagens: 2, descansoPassagens: 60, descansoDepois: 60,
          exercicios: [ex('Agachamento', 40, 20), ex('Flexão', 40, 20), ex('Polichinelo', 40, 20), ex('Afundo', 40, 20),
                       ex('Prancha', 40, 20), ex('Burpee', 40, 20), ex('Abdominal', 40, 20), ex('Corrida parada', 40, 20)] }]
      }
    },
    {
      chave: 'circuito5',
      descricao: '5 estações de 45 s com 15 s de transição, 3 passagens',
      treino: {
        nome: 'Circuito de 5 estações', iniciar: 10,
        blocos: [{ nome: 'Circuito', passagens: 3, descansoPassagens: 90, descansoDepois: 60,
          exercicios: [ex('Agachamento com salto', 45, 15), ex('Flexão', 45, 15), ex('Remada com elástico', 45, 15),
                       ex('Afundo alternado', 45, 15), ex('Prancha', 45, 15)] }]
      }
    }
  ];

  // Cada vez que um modelo é aberto vira um treino novo (id novo), para editar à vontade
  function deModelo(chave) {
    const m = MODELOS.find(function (x) { return x.chave === chave; });
    if (!m) return null;
    const t = M.normalizar(JSON.parse(JSON.stringify(m.treino)));
    t.id = M.novoId();
    return t;
  }

  // ---------- Link de compartilhamento ----------
  // Texto -> base64 "de URL" (troca + e / por - e _, sem =), aceitando acentos
  function paraBase64Url(texto) {
    const bytes = new TextEncoder().encode(texto);
    let bin = '';
    bytes.forEach(function (b) { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function deBase64Url(s) {
    s = s.replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    const bin = atob(s);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function enderecoBase() {
    return location.origin + location.pathname;
  }

  function gerarLink(treino) {
    const t = M.normalizar(treino);
    const leve = { formato: t.formato, versao: t.versao, nome: t.nome, iniciar: t.iniciar, blocos: t.blocos };
    return enderecoBase() + '#t=' + paraBase64Url(JSON.stringify(leve));
  }

  // Lê o treino de um endereço (ou só do "#t=..."). Devolve null se não houver.
  // Aceita também JSON puro: #t={"nome":...}  (útil para o app Portela Treino)
  function lerLink(hash) {
    const m = String(hash || '').match(/[#&]t=([^&\s]+)/);
    if (!m) return null;
    let bruto = m[1];
    try {
      let json;
      const decodificado = decodeURIComponent(bruto);
      if (decodificado.trim().charAt(0) === '{') json = decodificado;
      else json = deBase64Url(bruto);
      const t = M.normalizar(JSON.parse(json));
      t.id = M.novoId(); // sempre entra como treino novo no celular de quem recebeu
      return t;
    } catch (e) {
      return { erro: true };
    }
  }

  // Texto para WhatsApp: resumo do treino + link
  function textoWhatsApp(treino) {
    const t = M.normalizar(treino);
    const linhas = ['🏋️ *' + t.nome + '* · ' + M.mmss(M.tempoTotal(t))];
    t.blocos.forEach(function (b, i) {
      linhas.push('');
      linhas.push('*' + (t.blocos.length > 1 ? M.letra(i) + ' · ' : '') + b.nome + '* (' + b.passagens + (b.passagens === 1 ? ' passagem' : ' passagens') + ')');
      b.exercicios.forEach(function (e, j) {
        linhas.push('• ' + M.nomeExercicio(e, j) + ' ' + e.execucao + 's');
      });
    });
    linhas.push('');
    linhas.push('▶️ Abra no timer:');
    linhas.push(gerarLink(t));
    linhas.push('');
    linhas.push('_Forja Timer · Forje o seu treino_');
    return linhas.join('\n');
  }

  window.Armazenamento = {
    listar: listar,
    buscar: buscar,
    salvar: salvar,
    apagar: apagar,
    duplicar: duplicar,
    estaSalvo: estaSalvo,
    MODELOS: MODELOS,
    deModelo: deModelo,
    gerarLink: gerarLink,
    lerLink: lerLink,
    textoWhatsApp: textoWhatsApp
  };
})();
