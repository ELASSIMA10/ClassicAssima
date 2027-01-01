const SHELL_CACHE = 'classic-el-assima-shell-v30';
// Conserve le même cache audio pour éviter de retélécharger les 5 MP3
const AUDIO_CACHE = 'classic-el-assima-audio-v28';

const APP_SHELL = [
  './',
  './index.html',
  './style.css?v=30',
  './app.js?v=30',
  './manifest_v30.json',
  './images.png',
  './bg.jpeg',
  './icon_v21.jpeg'
];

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
        console.log('Shell cache skipped:', url, err);
      }
    })
  );
}

async function notifyClients(message) {
  const clients = await self.clients.matchAll({ includeUncontrolled: true });
  clients.forEach(client => client.postMessage(message));
}

async function cacheAudioFiles() {
  const cache = await caches.open(AUDIO_CACHE);
  let cachedCount = 0;
  for (const url of AUDIO_FILES) {
    try {
      const req = new Request(url);
      const existing = await cache.match(req, { ignoreSearch: true });
      if (existing) {
        cachedCount++;
        continue;
      }
      const res = await fetch(req);
      if (res && res.status === 200) {
        await cache.put(req, res);
        cachedCount++;
        await notifyClients({ type: 'AUDIO_CACHE_PROGRESS', cached: cachedCount, total: AUDIO_FILES.length });
      }
    } catch (err) {
      console.log('Audio cache skipped:', url, err);
    }
  }
  await notifyClients({ type: 'AUDIO_CACHE_PROGRESS', cached: cachedCount, total: AUDIO_FILES.length });
}

function fetchWithTimeout(request, timeoutMs) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), timeoutMs);
    fetch(request).then(
      res => { clearTimeout(timer); resolve(res); },
      err => { clearTimeout(timer); reject(err); }
    );
  });
}

async function networkFirst(request, cacheName, fallbackUrls = []) {
  const cache = await caches.open(cacheName);
  try {
    const res = await fetchWithTimeout(request, 2500);
    if (res && res.status === 200) {
      cache.put(request, res.clone());
      return res;
    }
  } catch {
    // Hors-ligne ou réseau trop lent : on bascule sur le cache
  }
  const cached = await caches.match(request, { ignoreSearch: true });
  if (cached) return cached;
  for (const url of fallbackUrls) {
    const fb = await caches.match(url, { ignoreSearch: true });
    if (fb) return fb;
  }
  return fetch(request);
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

  // Lecture audio Range (206 Partial Content hors-ligne)
  if (request.headers.get('range')) {
    event.respondWith(
      caches.match(request, { ignoreSearch: true }).then(cached => {
        if (cached) return serveRangeRequest(request, cached);
        return fetch(request);
      })
    );
    return;
  }

  // Pages HTML : réseau d'abord (2.5s max) pour voir immédiatement les mises à jour, sinon cache
  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, SHELL_CACHE, ['./index.html', './']));
    return;
  }

  // CSS / JS / manifest : réseau d'abord (2.5s max), sinon cache hors-ligne
  if (/\.(html|css|js|json)$/i.test(url.pathname)) {
    event.respondWith(networkFirst(request, SHELL_CACHE));
    return;
  }

  // Images et audio : cache d'abord pour vitesse & mode hors-ligne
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
