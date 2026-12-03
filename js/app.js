/*
 * app.js — liga tudo: abas "Meus treinos" / "Montar" e links recebidos.
 */
(function () {
  'use strict';

  const abas = document.querySelectorAll('[data-aba]');
  const telas = { treinos: document.getElementById('v-treinos'), montar: document.getElementById('v-montar') };
  let atual = null;

  function irPara(nome) {
    atual = nome;
    Object.keys(telas).forEach(function (k) { telas[k].hidden = k !== nome; });
    abas.forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.aba === nome)); });
    if (nome === 'treinos') window.Treinos.desenhar();
    if (nome === 'montar') window.Montar.desenhar();
    try { sessionStorage.setItem('portela-timer:aba', nome); } catch (e) { /* ignora */ }
    window.scrollTo(0, 0);
  }

  function atualizarAbas() {
    const b = document.querySelector('[data-aba="montar"]');
    if (b) b.classList.toggle('pendente', window.Montar.temAlteracoes());
  }

  abas.forEach(function (b) {
    b.addEventListener('click', function () { irPara(b.dataset.aba); });
  });

  // Recebeu link de treino enquanto o app já estava aberto
  window.addEventListener('hashchange', function () { window.Treinos.verificarLink(); });

  window.App = { irPara: irPara, atualizarAbas: atualizarAbas, atual: function () { return atual; } };

  let inicial = 'treinos';
  try { inicial = sessionStorage.getItem('portela-timer:aba') || 'treinos'; } catch (e) { /* ignora */ }
  irPara(inicial);
  atualizarAbas();
  window.Treinos.verificarLink();

  // Funcionar sem internet: registra o service worker (precisa de https ou localhost)
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () { /* sem modo offline */ });
    });
  }
})();
