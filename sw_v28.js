const SHELL_CACHE = 'classic-el-assima-shell-v28';
const AUDIO_CACHE = 'classic-el-assima-audio-v28';

// Fichiers essentiels de l'interface (petits et rapides à mettre en cache)
const APP_SHELL = [
  './',
  './index.html',
  './style.css',
  './app.js?v=28',
  './manifest_v28.json',
  './images.png',
  './bg.jpeg',
  './icon_v21.jpeg'
];

// Fichiers audio mis en cache un par un (sans bloquer l'installation de l'app)
const AUDIO_FILES = [
  "./Medina d'alger.mp3",
  "./El Assima - Men Matar l’Matar ( Album Classic ) - El Assima.mp3",
  "./El Assima - Café des sports  مقهى الرياضات ( Album Classic ).mp3",
  "./El Assima - Sdaha Ma Yzoul  (Album Classic).mp3",
  "./El Assima - L’belda w L’bled ( Album Classic ).mp3"
];

async function cacheAppShell() {
  const cache = await caches.open(SHELL_CACHE);
  await Promise.all(
    APP_SHELL.map(async (url) => {
      try {
        const req = new Request(url, { cache: 'reload' });
        const res = await fetch(req);
        if (res && res.status === 200) {
          await cache.put(url, res);
        }
      } catch (err) {
        // Ne pas bloquer tout le cache si un fichier secondaire échoue
        console.log('Shell cache skipped:', url, err);
      }
    })
  );
}

async function cacheAudioFiles() {
  const cache = await caches.open(AUDIO_CACHE);
  for (const url of AUDIO_FILES) {
    try {
      const req = new Request(url);
      const existing = await cache.match(req, { ignoreSearch: true });
      if (existing) continue;
      const res = await fetch(req);
      if (res && res.status === 200) {
        await cache.put(req, res);
      }
    } catch (err) {
      // Continue avec les autres pistes même si une échoue ou si le réseau coupe
      console.log('Audio cache skipped:', url, err);
    }
  }
}

async function serveRangeRequest(request, cachedResponse) {
  const rangeHeader = request.headers.get('range');
  const buf = await cachedResponse.arrayBuffer();
  const total = buf.byteLength;
  const contentType = cachedResponse.headers.get('Content-Type') || 'audio/mpeg';

  if (!rangeHeader) {
    return new Response(buf, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Length': String(total),
        'Accept-Ranges': 'bytes'
      }
    });
  }

  const match = /bytes=(\d*)-(\d*)/.exec(rangeHeader);
  if (!match) {
    return new Response(null, {
      status: 416,
      headers: { 'Content-Range': `bytes */${total}` }
    });
  }

  let start = match[1] === '' ? 0 : parseInt(match[1], 10);
  let end = match[2] === '' ? total - 1 : parseInt(match[2], 10);

  if (match[1] === '' && match[2] !== '') {
    const suffixLength = parseInt(match[2], 10);
    start = Math.max(0, total - suffixLength);
    end = total - 1;
  }

  if (isNaN(start) || isNaN(end) || start > end || start >= total) {
    return new Response(null, {
      status: 416,
      headers: { 'Content-Range': `bytes */${total}` }
    });
  }

  end = Math.min(end, total - 1);
  const sliced = buf.slice(start, end + 1);

  return new Response(sliced, {
    status: 206,
    statusText: 'Partial Content',
    headers: {
      'Content-Type': contentType,
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Content-Length': String(sliced.byteLength),
      'Accept-Ranges': 'bytes'
    }
  });
}

self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(cacheAppShell());
});

self.addEventListener('activate', event => {
  event.waitUntil(
    Promise.all([
      self.clients.claim(),
      caches.keys().then(cacheNames =>
        Promise.all(
          cacheNames
            .filter(name => name !== SHELL_CACHE && name !== AUDIO_CACHE)
            .map(name => caches.delete(name))
        )
      )
    ])
  );
});

self.addEventListener('message', event => {
  if (event.data === 'CACHE_AUDIO') {
    event.waitUntil(cacheAudioFiles());
  }
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Requêtes audio Range (indispensable pour la lecture hors-ligne sur iOS/Android)
  if (request.headers.get('range')) {
    event.respondWith(
      caches.match(request, { ignoreSearch: true }).then(cached => {
        if (cached) {
          return serveRangeRequest(request, cached);
        }
        return fetch(request);
      })
    );
    return;
  }

  // Navigation (ouverture de l'app hors-ligne)
  if (request.mode === 'navigate') {
    event.respondWith(
      caches.match(request, { ignoreSearch: true })
        .then(cached => cached || caches.match('./index.html') || caches.match('./'))
        .then(cached => cached || fetch(request))
    );
    return;
  }

  // Ressources de l'app et fichiers audio : cache d'abord, puis réseau avec mise en cache
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then(cached => {
      if (cached) return cached;

      return fetch(request).then(response => {
        if (response && response.status === 200) {
          const copy = response.clone();
          const isAudio = /\.(mp3|mp4|m4a|wav|ogg)$/i.test(url.pathname);
          const targetCache = isAudio ? AUDIO_CACHE : SHELL_CACHE;
          caches.open(targetCache).then(cache => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});
