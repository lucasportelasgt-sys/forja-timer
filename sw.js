/*
 * sw.js — faz o app funcionar sem internet depois do primeiro acesso.
 *
 * Estratégia: responde na hora com a cópia guardada no celular e, em segundo
 * plano, busca a versão nova na internet. Assim, quando você publicar uma
 * mudança, ela aparece a partir da segunda vez que o app for aberto.
 *
 * Se mudar a lista de ARQUIVOS, aumente o número da VERSAO.
 */
const VERSAO = 'forja-timer-v5';
const ARQUIVOS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/estilo.css',
  './js/modelo.js',
  './js/armazenamento.js',
  './js/relogio.js',
  './js/sinais.js',
  './js/bloqueio.js',
  './js/treinar.js',
  './js/montar.js',
  './js/treinos.js',
  './js/app.js',
  './icones/icone-192.png',
  './icones/icone-512.png',
  './icones/icone-maskable-512.png',
  './icones/apple-touch-icon.png',
  './icones/marca-64.png',
  './icones/favicon-32.png'
];

self.addEventListener('install', function (ev) {
  ev.waitUntil(
    caches.open(VERSAO).then(function (c) { return c.addAll(ARQUIVOS); }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (ev) {
  ev.waitUntil(
    caches.keys().then(function (nomes) {
      return Promise.all(nomes.filter(function (n) { return n !== VERSAO; }).map(function (n) { return caches.delete(n); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (ev) {
  const req = ev.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;

  // Abrir o app (inclusive por link com #t=...) sempre usa a página principal
  const caminho = new URL(req.url).pathname;
  const ehInicio = req.mode === 'navigate' && (caminho.endsWith('/') || caminho.endsWith('/index.html'));
  const chave = ehInicio ? './index.html' : req;

  ev.respondWith(
    caches.open(VERSAO).then(function (cache) {
      return cache.match(chave, { ignoreSearch: true }).then(function (guardado) {
        const daRede = fetch(req).then(function (resp) {
          if (resp && resp.ok) cache.put(chave, resp.clone());
          return resp;
        }).catch(function () { return guardado; });
        if (guardado) { ev.waitUntil(daRede); return guardado; }
        return daRede;
      });
    })
  );
});
