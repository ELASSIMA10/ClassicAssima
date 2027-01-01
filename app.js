const AUDIO_CACHE = 'classic-el-assima-audio-v28';

const audio = document.getElementById('mainAudio');
let isPlaying = false;
let currentTrackIndex = 0;
let isLooping = false;
let isShuffling = false;
let isSwapping = false;
let lastVolume = 1;
const cachedTrackUrls = new Set();

// Playlist officielle (5 pistes)
const tracks = [
    { name: "Medina d'Alger", artist: "El Assima", url: "Medina d'alger.mp3" },
    { name: "Men Matar l’Matar", artist: "El Assima • Album Classic", url: "El Assima - Men Matar l’Matar ( Album Classic ) - El Assima.mp3" },
    { name: "Café des sports  مقهى الرياضات", artist: "El Assima • Album Classic", url: "El Assima - Café des sports  مقهى الرياضات ( Album Classic ).mp3" },
    { name: "Sdaha Ma Yzoul", artist: "El Assima • Album Classic", url: "El Assima - Sdaha Ma Yzoul  (Album Classic).mp3" },
    { name: "L’belda w L’bled", artist: "El Assima • Album Classic", url: "El Assima - L’belda w L’bled ( Album Classic ).mp3" }
];

const playBtn = document.getElementById('playBtn');
const playIcon = document.getElementById('playIcon');
const prevBtn = document.getElementById('prevBtn');
const nextBtn = document.getElementById('nextBtn');
const loopBtn = document.getElementById('loopBtn');
const shuffleBtn = document.getElementById('shuffleBtn');
const progressBar = document.getElementById('progressBar');
const volumeBar = document.getElementById('volumeBar');
const muteBtn = document.getElementById('muteBtn');
const volumeIcon = document.getElementById('volumeIcon');
const currentTimeEl = document.getElementById('currentTime');
const durationEl = document.getElementById('duration');
const trackTitle = document.getElementById('trackTitle');
const trackArtist = document.getElementById('trackArtist');
const trackIndexLabel = document.getElementById('trackIndexLabel');
const trackCountBadge = document.getElementById('trackCountBadge');
const nowPlayingPill = document.getElementById('nowPlayingPill');
const albumArtContainer = document.getElementById('albumArtContainer');
const playlistEl = document.getElementById('playlist');
const offlineBadge = document.getElementById('offlineBadge');
const offlineText = document.getElementById('offlineText');

const playSvg = '<path d="M8 5v14l11-7z"/>';
const pauseSvg = '<path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/>';
const volHighSvg = '<path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/>';
const volMuteSvg = '<path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"/>';
const checkSvg = '<svg viewBox="0 0 24 24"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>';

function setRangeFill(input) {
    const min = parseFloat(input.min) || 0;
    const max = parseFloat(input.max) || 100;
    const val = parseFloat(input.value) || 0;
    const pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
    input.style.background = `linear-gradient(to right, #e11d2e 0%, #e11d2e ${pct}%, rgba(255, 255, 255, 0.14) ${pct}%, rgba(255, 255, 255, 0.14) 100%)`;
}

function setPlaybackUI(playing) {
    playIcon.innerHTML = playing ? pauseSvg : playSvg;
    albumArtContainer.classList.toggle('playing', playing);
    nowPlayingPill.textContent = playing ? 'En lecture' : 'En pause';
    nowPlayingPill.classList.toggle('playing', playing);

    const items = playlistEl.querySelectorAll('li[data-index]');
    items.forEach(item => {
        const idx = parseInt(item.dataset.index, 10);
        item.classList.toggle('is-playing', playing && idx === currentTrackIndex);
    });
}

function togglePlay() {
    if (tracks.length === 0) return;
    if (isPlaying) {
        audio.pause();
    } else {
        audio.play().catch(e => console.log("Play failed:", e));
    }
}

audio.addEventListener('play', () => {
    isSwapping = false;
    isPlaying = true;
    setPlaybackUI(true);
    if ('mediaSession' in navigator) {
        navigator.mediaSession.playbackState = 'playing';
    }
});

audio.addEventListener('pause', () => {
    if (isSwapping) return;
    isPlaying = false;
    setPlaybackUI(false);
    if ('mediaSession' in navigator) {
        navigator.mediaSession.playbackState = 'paused';
    }
});

audio.addEventListener('timeupdate', updateProgress);
audio.addEventListener('loadedmetadata', () => {
    durationEl.textContent = formatTime(audio.duration);
    progressBar.max = audio.duration || 100;
    setRangeFill(progressBar);
});

audio.addEventListener('ended', () => {
    if (isLooping) {
        audio.currentTime = 0;
        audio.play().catch(e => console.log(e));
    } else {
        nextTrack(true);
    }
});

progressBar.addEventListener('input', (e) => {
    const time = parseFloat(e.target.value) || 0;
    audio.currentTime = time;
    currentTimeEl.textContent = formatTime(time);
    setRangeFill(progressBar);
});

function updateProgress() {
    const { duration, currentTime } = audio;
    if (isNaN(duration)) return;
    progressBar.value = currentTime;
    currentTimeEl.textContent = formatTime(currentTime);
    setRangeFill(progressBar);
}

function formatTime(seconds) {
    if (!isFinite(seconds) || seconds < 0) return '0:00';
    const min = Math.floor(seconds / 60);
    const sec = Math.floor(seconds % 60);
    return `${min}:${sec < 10 ? '0' : ''}${sec}`;
}

function renderPlaylist() {
    playlistEl.innerHTML = '';
    trackCountBadge.textContent = `${tracks.length} titre${tracks.length > 1 ? 's' : ''}`;

    if (tracks.length === 0) {
        playlistEl.innerHTML = '<li class="playlist-empty">Aucune musique chargée</li>';
        return;
    }

    tracks.forEach((track, index) => {
        const li = document.createElement('li');
        li.dataset.index = String(index);
        if (index === currentTrackIndex) {
            li.classList.add('active');
            if (isPlaying) li.classList.add('is-playing');
        }

        const num = String(index + 1).padStart(2, '0');
        const isCached = cachedTrackUrls.has(track.url);
        const leadingContent = index === currentTrackIndex
            ? '<div class="eq-bars"><span></span><span></span><span></span></div>'
            : num;

        li.innerHTML = `
            <div class="track-leading">${leadingContent}</div>
            <div class="track-meta">
                <div class="track-item-title"></div>
                <div class="track-item-sub"></div>
            </div>
            <div class="track-cache-icon${isCached ? ' cached' : ''}" title="Disponible hors-ligne">${checkSvg}</div>
        `;
        li.querySelector('.track-item-title').textContent = track.name;
        li.querySelector('.track-item-sub').textContent = track.artist;

        li.addEventListener('click', () => {
            if (index === currentTrackIndex) {
                togglePlay();
                return;
            }
            currentTrackIndex = index;
            isPlaying = true;
            loadTrack(currentTrackIndex);
        });

        playlistEl.appendChild(li);
    });
}

function loadTrack(index) {
    if (tracks.length === 0) return;
    const track = tracks[index];

    isSwapping = true;
    const absoluteUrl = new URL(track.url, window.location.href).href;
    if (audio.src !== absoluteUrl) {
        audio.src = track.url;
        audio.autoplay = isPlaying;
        progressBar.value = 0;
        currentTimeEl.textContent = '0:00';
        durationEl.textContent = '0:00';
        setRangeFill(progressBar);
    }

    trackTitle.textContent = track.name;
    trackArtist.textContent = track.artist;
    trackIndexLabel.textContent = `${index + 1} / ${tracks.length}`;

    updateMediaSession();
    renderPlaylist();

    const activeEl = playlistEl.querySelector(`li[data-index="${index}"]`);
    if (activeEl && activeEl.scrollIntoView) {
        activeEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    if (isPlaying) {
        audio.play().catch(() => {
            setTimeout(() => { if (isPlaying) audio.play().catch(() => {}); }, 200);
        });
    } else {
        setPlaybackUI(false);
    }
}

function getNextIndex() {
    if (tracks.length <= 1) return 0;
    if (isShuffling) {
        let next = currentTrackIndex;
        while (next === currentTrackIndex) {
            next = Math.floor(Math.random() * tracks.length);
        }
        return next;
    }
    return (currentTrackIndex + 1) % tracks.length;
}

function prevTrack() {
    if (tracks.length === 0) return;
    if (audio.currentTime > 3) {
        audio.currentTime = 0;
        return;
    }
    isPlaying = true;
    currentTrackIndex = (currentTrackIndex - 1 + tracks.length) % tracks.length;
    loadTrack(currentTrackIndex);
}

function nextTrack(forcePlay = false) {
    if (tracks.length === 0) return;
    if (forcePlay) isPlaying = true;
    currentTrackIndex = getNextIndex();
    loadTrack(currentTrackIndex);
}

playBtn.addEventListener('click', togglePlay);
prevBtn.addEventListener('click', prevTrack);
nextBtn.addEventListener('click', () => nextTrack(true));

loopBtn.addEventListener('click', () => {
    isLooping = !isLooping;
    loopBtn.classList.toggle('active', isLooping);
});

shuffleBtn.addEventListener('click', () => {
    isShuffling = !isShuffling;
    shuffleBtn.classList.toggle('active', isShuffling);
});

if (volumeBar && muteBtn) {
    setRangeFill(volumeBar);
    volumeBar.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        audio.volume = val;
        if (val > 0) lastVolume = val;
        volumeIcon.innerHTML = val === 0 ? volMuteSvg : volHighSvg;
        setRangeFill(volumeBar);
    });
    muteBtn.addEventListener('click', () => {
        if (audio.volume > 0) {
            lastVolume = audio.volume;
            audio.volume = 0;
            volumeBar.value = 0;
            volumeIcon.innerHTML = volMuteSvg;
        } else {
            audio.volume = lastVolume || 1;
            volumeBar.value = audio.volume;
            volumeIcon.innerHTML = volHighSvg;
        }
        setRangeFill(volumeBar);
    });
}

// Raccourcis clavier (ordinateur)
document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') return;
    if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
    } else if (e.code === 'ArrowRight') {
        audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 5);
    } else if (e.code === 'ArrowLeft') {
        audio.currentTime = Math.max(0, audio.currentTime - 5);
    }
});

function updateMediaSession() {
    if ('mediaSession' in navigator) {
        const track = tracks[currentTrackIndex];
        navigator.mediaSession.metadata = new MediaMetadata({
            title: track.name,
            artist: "CLASS1C El Assima",
            album: "El Assima Collection",
            artwork: [{ src: 'images.png', sizes: '512x512', type: 'image/png' }]
        });
        navigator.mediaSession.setActionHandler('play', () => togglePlay());
        navigator.mediaSession.setActionHandler('pause', () => togglePlay());
        navigator.mediaSession.setActionHandler('previoustrack', () => prevTrack());
        navigator.mediaSession.setActionHandler('nexttrack', () => nextTrack(true));
    }
}

// Statut hors-ligne + indicateur par chanson
async function refreshOfflineStatus() {
    if (!('caches' in window)) {
        offlineBadge.classList.remove('ready', 'offline');
        offlineText.textContent = navigator.onLine ? 'En ligne' : 'Hors-ligne';
        return;
    }
    try {
        const cache = await caches.open(AUDIO_CACHE);
        cachedTrackUrls.clear();
        for (const track of tracks) {
            const match = await cache.match(new Request(track.url), { ignoreSearch: true });
            if (match) cachedTrackUrls.add(track.url);
        }

        const cachedCount = cachedTrackUrls.size;
        const total = tracks.length;
        offlineBadge.classList.remove('ready', 'offline');

        if (!navigator.onLine) {
            offlineBadge.classList.add('offline');
            offlineText.textContent = `Hors-ligne • ${cachedCount}/${total} prêtes`;
        } else if (cachedCount === total) {
            offlineBadge.classList.add('ready');
            offlineText.textContent = `Prêt hors-ligne (${cachedCount}/${total})`;
        } else {
            offlineText.textContent = `Mise en cache (${cachedCount}/${total})…`;
        }

        const items = playlistEl.querySelectorAll('li[data-index]');
        items.forEach(item => {
            const idx = parseInt(item.dataset.index, 10);
            const icon = item.querySelector('.track-cache-icon');
            if (icon) icon.classList.toggle('cached', cachedTrackUrls.has(tracks[idx].url));
        });
    } catch {
        offlineText.textContent = navigator.onLine ? 'En ligne' : 'Hors-ligne';
    }
}

if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', (event) => {
        if (event.data && event.data.type === 'AUDIO_CACHE_PROGRESS') {
            refreshOfflineStatus();
        }
    });
}
window.addEventListener('online', refreshOfflineStatus);
window.addEventListener('offline', refreshOfflineStatus);

setRangeFill(progressBar);
loadTrack(0);
refreshOfflineStatus();

// Autoplay discret au chargement
window.addEventListener('load', () => {
    setTimeout(() => {
        if (!isPlaying) {
            audio.play().then(() => { isPlaying = true; }).catch(() => {});
        }
    }, 1200);
});
