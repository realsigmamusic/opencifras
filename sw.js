const CACHE_NAME = '2.10.2';
const STATIC_CACHE = `opencifras-static-${CACHE_NAME}`;
const SONGS_CACHE = 'opencifras-songs';
// Tempos máximos de espera pela rede. "Sinal sem internet" (conecta mas não trafega) NÃO falha
// rápido: sem esses limites uma requisição fica pendurada por minutos e trava o app.
const TIMEOUT_WITH_COPY = 1500;     // há cópia salva: espera pouco e usa a cópia
const TIMEOUT_NO_COPY   = 8000;     // não há cópia: vale esperar mais pela rede
const TIMEOUT_REVALIDATE = 15000;   // atualização em segundo plano (ninguém espera por ela)

const ASSETS = [
  './index.html',
  './manifest.json',
  './assets/maskable_icon_x512.png',
  './assets/banner1.webp',
  './assets/banner2.webp',
  './assets/css/song.css',
  './assets/css/style.css',
  './assets/js/app.js',
  './assets/js/song.js',
  './assets/js/analysis.js',
  './assets/js/chord-set.js',
  './assets/js/key-labels.js',
  './assets/js/local-songs.js',
  './assets/vendor/fuse.min.js',
  './assets/vendor/chordsheetjs.min.js',
  './assets/vendor/jspdf.umd.min.js',
  './assets/vendor/chordsheetjs-pdf.min.js',
  './songs.json'
];

// helpers
function isDataRequest(url) {
  return url.pathname.endsWith('songs.json') || url.pathname.endsWith('.cho');
}

// Network-first com timeout: cai no cache se a rede FALHAR ou DEMORAR demais
async function networkFirst(request) {
  const cache = await caches.open(SONGS_CACHE);
  const cached = await cache.match(request, { ignoreSearch: true });
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), cached ? TIMEOUT_WITH_COPY : TIMEOUT_NO_COPY);
  try {
    const res = await fetch(request, { cache: 'no-store', signal: ctrl.signal });
    clearTimeout(timer);
    if (res && res.ok) {
      cache.put(request, res.clone());
      return res;
    }
    // Servidor respondeu com erro (404, 5xx...): se há cópia salva, ela vale mais
    return cached || res;
  } catch (err) {
    clearTimeout(timer);
    return cached || new Response('Offline e sem cópia salva.', { status: 503 });
  }
}

// Stale-while-revalidate: entrega o cache na hora e atualiza em segundo plano
async function staleWhileRevalidate(request, event) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(request, { ignoreSearch: true });
  // Sem cópia salva, a página fica esperando esta resposta: precisa de limite de tempo
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), cached ? TIMEOUT_REVALIDATE : TIMEOUT_NO_COPY);
  const update = fetch(request, { signal: ctrl.signal })
    .then(res => {
      clearTimeout(timer);
      if (res && res.ok) cache.put(request, res.clone());
      return res;
    })
    .catch(() => { clearTimeout(timer); return null; }); // offline: ignora em silêncio
  if (cached) {
    event.waitUntil(update);
    return cached;
  }
  return (await update) || new Response('', { status: 504 });
}

// Baixa as músicas que AINDA NÃO estão no cache. Roda na instalação e também
// toda vez que o app abre online, então cifras novas ficam offline sem precisar
// subir a versão do SW. Falhas individuais não derrubam nada.
async function syncSongs() {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    const res = await fetch('./songs.json', { cache: 'no-store', signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) return;

    const cache = await caches.open(SONGS_CACHE);
    await cache.put('./songs.json', res.clone());
    const songs = await res.json();

    const urls = songs.map(s => s.file).filter(Boolean);
    const missing = [];
    for (const u of urls) {
      if (!(await cache.match(u))) missing.push(u);
    }

    let ok = 0;
    for (let i = 0; i < missing.length; i += 6) {
      const batch = missing.slice(i, i + 6);
      const results = await Promise.allSettled(batch.map(async u => {
        const c = new AbortController();
        const t = setTimeout(() => c.abort(), 10000); // sem limite, um arquivo preso trava a instalação
        try {
          const r = await fetch(u, { cache: 'no-store', signal: c.signal });
          if (!r.ok) throw new Error(`HTTP ${r.status} em ${u}`);
          await cache.put(u, r);
        } finally { clearTimeout(t); }
      }));
      ok += results.filter(r => r.status === 'fulfilled').length;
    }
    console.log(`SW: ${urls.length - missing.length + ok}/${urls.length} músicas disponíveis offline.`);
  } catch (err) {
    console.warn('SW: não foi possível sincronizar as músicas:', err);
  }
}

// ciclo de vida
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(STATIC_CACHE);
    // Arquivo que o servidor não tem (404) é só avisado e não impede o resto. Já falta de REDE
    // cancela a instalação: assim a versão anterior (que está completa) continua valendo e o
    // navegador tenta de novo depois. Sem isso, uma atualização feita com internet ruim apagava
    // o cache antigo (no activate) e deixava o app novo com buracos, quebrando o modo offline.
    const results = await Promise.allSettled(ASSETS.map(async url => {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 30000);
      try {
        const res = await fetch(new Request(url, { cache: 'reload' }), { signal: ctrl.signal });
        if (!res.ok) { console.warn(`SW: ${url} respondeu HTTP ${res.status}, ficou de fora do cache`); return; }
        await cache.put(url, res);
      } finally { clearTimeout(timer); }
    }));
    const failed = results.filter(r => r.status === 'rejected');
    if (failed.length) throw new Error(`SW: sem rede para baixar ${failed.length} arquivo(s) do app; mantendo a versão anterior.`);
    await syncSongs();
  })());
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter(k => k !== STATIC_CACHE && k !== SONGS_CACHE)
        .map(k => caches.delete(k))
    );
    await self.clients.claim();
  })());
});

// fetch
let songsTopUpStarted = false; // uma sincronização por "vida" do SW

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || !req.url.startsWith('http')) return;

  const url = new URL(req.url);

  // Navegação (start_url, ?file=..., etc.): sempre o index.html do cache
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      const cached = await caches.match('./index.html', { ignoreSearch: true });
      if (cached) return cached;
      try { return await fetch(req); }
      catch { return new Response('Offline', { status: 503 }); }
    })());
    return;
  }

  // songs.json e .cho
  if (isDataRequest(url)) {
    if (!songsTopUpStarted && url.pathname.endsWith('songs.json')) {
      songsTopUpStarted = true;
      e.waitUntil(syncSongs()); // completa o que faltar, em segundo plano
    }
    e.respondWith(networkFirst(req));
    return;
  }

  // Todo o resto (js, css, imagens, webp...): stale-while-revalidate
  e.respondWith(staleWhileRevalidate(req, e));
});