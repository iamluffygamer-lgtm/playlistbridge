/**
 * PlaylistBridge - script.js (V1.2 Artist Mode)
 * Core Logic:
 * 1. Metadata First (iTunes API)
 * 2. Shareable Sessions (URL Hash)
 * 3. AI Pattern Detection
 * 4. Artist Mode Routing (New)
 */

// --- CONFIG ---
const ITUNES_API = 'https://itunes.apple.com/search';

// --- STATE ---
let currentPlatform = 'yt_music'; // Default
let videoIdsForPlaylist = [];
let isProcessing = false;
let currentArtistName = ''; // To store detected artist

// --- DOM ELEMENTS ---
const elements = {
    input: document.getElementById('songInput'),
    generateBtn: document.getElementById('generateBtn'),
    clearBtn: document.getElementById('clearBtn'),
    statusMsg: document.getElementById('statusMsg'),
    loader: document.querySelector('.loader'),
    resultsSection: document.getElementById('resultsSection'),
    resultsList: document.getElementById('resultsList'),
    countDisplay: document.getElementById('countDisplay'),
    playAllBtn: document.getElementById('playAllBtn'),
    playAllSubtext: document.getElementById('playAllSubtext'),
    platformBtns: document.querySelectorAll('.platform-btn'),
    shareBtn: document.getElementById('shareBtn'),
    aiBadge: document.getElementById('aiBadge'),
    
    // Artist Mode Elements
    artistModeSection: document.getElementById('artistModeSection'),
    playlistModeSection: document.getElementById('playlistModeSection'),
    artistNameDisplay: document.getElementById('artistNameDisplay'),
    artistLinkBtn: document.getElementById('artistLinkBtn')
};

// --- INIT ---
function init() {
    // 1. Check for Shareable Session Hash on Load
    checkSessionHash();

    // 2. Event Listeners
    elements.generateBtn.addEventListener('click', () => handleGenerate(false));
    elements.clearBtn.addEventListener('click', clearApp);
    elements.shareBtn.addEventListener('click', copyShareLink);
    
    // 3. Keyboard Shortcut (Ctrl + Enter)
    document.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
            if (!isProcessing) handleGenerate(false);
        }
    });

    // 4. Auto-focus
    elements.input.focus();
    
    // 5. Platform Selector Logic
    elements.platformBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
            elements.platformBtns.forEach(b => b.classList.remove('selected'));
            e.target.classList.add('selected');
            currentPlatform = e.target.dataset.platform;
            
            // Re-render based on current state (Artist or Playlist)
            if (elements.resultsSection.classList.contains('hidden') === false) {
                if (!elements.artistModeSection.classList.contains('hidden')) {
                     // Update Artist Button Link only
                     updateArtistButton(currentArtistName);
                     updateSessionHash(null, currentArtistName); // Update hash for artist
                } else if (elements.resultsList.children.length > 0) {
                    regenerateLinks();
                    updateSessionHash();
                }
            }
        });
    });
}

// --- ARTIST DETECTION LOGIC ---

/**
 * Checks if input looks like a single artist name rather than a song list
 */
function isArtistInput(text) {
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
    
    // Rule 1: Must be exactly one non-empty line
    if (lines.length !== 1) return false;
    
    const line = lines[0];

    // Rule 2: Length check (Artist names are usually short, e.g. "Coldplay")
    // Allow up to 4 words to cover "The Rolling Stones", but "Taylor Swift" is 2.
    const wordCount = line.split(/\s+/).length;
    if (wordCount > 4) return false; 

    // Rule 3: No song separators ( -, –, feat, ft, official)
    const separatorPattern = /(-|–|feat\.?|ft\.?|official|video|lyric)/i;
    if (separatorPattern.test(line)) return false;

    // Rule 4: No numbers (e.g. "1. Song")
    // Exception: Bands like "Maroon 5" or "blink-182" - tricky, but for safety:
    // If it starts with a number followed by dot/space, it's a list.
    if (/^\d+(\.|-|\s)/.test(line)) return false;

    return true;
}

function handleArtistMode(artistName) {
    currentArtistName = artistName; // Store for platform switching
    
    // UI Switch
    elements.playlistModeSection.classList.add('hidden');
    elements.artistModeSection.classList.remove('hidden');
    
    // Populate Info
    elements.artistNameDisplay.textContent = artistName;
    updateArtistButton(artistName);

    // Update Hash for sharing artist session
    // We reuse the existing 's' param but treat it as artist if single line logic holds on decode
    updateSessionHash(null, artistName);
}

function updateArtistButton(artistName) {
    const q = encodeURIComponent(artistName);
    let url = '';
    let btnText = '';

    switch (currentPlatform) {
        // UPDATED: Spotify link fix
        case 'spotify':
            url = `https://open.spotify.com/search/${q}`;
            btnText = 'Open Artist on Spotify';
            break;
        case 'yt_music':
            url = `https://music.youtube.com/search?q=${q}`;
            btnText = 'Open Artist on YouTube Music';
            break;
        case 'youtube':
            url = `https://www.youtube.com/results?search_query=${q}+official+music`;
            btnText = 'Open Artist on YouTube';
            break;
        default:
            url = `https://music.youtube.com/search?q=${q}`;
            btnText = 'Open Artist';
    }

    elements.artistLinkBtn.href = url;
    elements.artistLinkBtn.textContent = btnText;
}


// --- SESSION LOGIC (NO BACKEND) ---

function checkSessionHash() {
    const hash = window.location.hash;
    if (!hash || !hash.includes('p=') || !hash.includes('s=')) return;

    try {
        const params = new URLSearchParams(hash.substring(1));
        const platform = params.get('p');
        const contentEncoded = params.get('s');

        if (platform && contentEncoded) {
            currentPlatform = platform;
            elements.platformBtns.forEach(b => {
                b.classList.toggle('selected', b.dataset.platform === platform);
            });

            const content = decodeURIComponent(contentEncoded);
            
            // Check if this is an artist session or playlist session
            if (isArtistInput(content)) {
                elements.input.value = content;
                // Directly trigger artist mode UI without full generate flow
                elements.resultsSection.classList.remove('hidden');
                handleArtistMode(content);
            } else {
                const songList = content.split('|');
                elements.input.value = songList.join('\n');
                handleGenerate(true);
            }
        }
    } catch (e) {
        console.warn('Invalid session link');
    }
}

function updateSessionHash(songList, artistName = null) {
    let content = '';
    
    if (artistName) {
        content = artistName;
    } else {
        if (!songList) {
            const rawText = elements.input.value;
            songList = parseSongList(rawText);
        }
        if (songList.length === 0) return;
        content = songList.join('|');
    }

    const hash = `p=${currentPlatform}&s=${encodeURIComponent(content)}`;
    history.replaceState(null, null, '#' + hash);
}

function copyShareLink() {
    const url = window.location.href;
    navigator.clipboard.writeText(url).then(() => {
        const originalText = elements.shareBtn.textContent;
        elements.shareBtn.textContent = 'Link copied — anyone can open this session ✅';
        setTimeout(() => {
            elements.shareBtn.textContent = originalText;
        }, 3000);
    });
}

// --- MAIN LOGIC ---
async function handleGenerate(isAutoLoad = false) {
    if (isProcessing) return;
    
    let rawText = elements.input.value.trim();
    
    if (!rawText) {
         showStatus('Please paste a list or artist name.', 'error');
         return;
    }

    // ✨ ARTIST MODE CHECK
    if (isArtistInput(rawText)) {
        elements.resultsSection.classList.remove('hidden');
        handleArtistMode(rawText);
        showStatus('Artist detected.', 'normal');
        return; // Stop playlist generation
    }

    // Normal Playlist Flow
    
    // AI Detection & Cleaning
    const aiPattern = /^(\d+\.|-|\*)\s+/m; 
    if (aiPattern.test(rawText)) {
        elements.aiBadge.classList.remove('hidden');
        setTimeout(() => elements.aiBadge.classList.add('hidden'), 5000);
    } else {
        elements.aiBadge.classList.add('hidden');
    }

    const songList = parseSongList(rawText);

    if (songList.length === 0) {
        showStatus('Please paste a list of songs.', 'error');
        return;
    }

    if (songList.length > 50) { // Updated to 50 as per prompt suggestion
        showStatus('Limit: 50 songs max for performance.', 'error');
        return;
    }

    // Reset UI for Playlist Mode
    elements.artistModeSection.classList.add('hidden');
    elements.playlistModeSection.classList.remove('hidden');
    
    updateSessionHash(songList);

    isProcessing = true;
    elements.generateBtn.disabled = true;
    elements.loader.classList.remove('hidden');
    elements.resultsList.innerHTML = '';
    elements.resultsSection.classList.remove('hidden');
    videoIdsForPlaylist = []; 
    updatePlayAllVisibility(false); 

    const msg = isAutoLoad ? `Loading shared session (${songList.length} songs)...` : `Processing ${songList.length} songs...`;
    showStatus(msg);

    // ⚡ STEP 1: Metadata & Visuals
    const metaPromises = songList.map(song => fetchMetadataAndRender(song));
    await Promise.all(metaPromises);

    showStatus(`Links ready!`);
    
    // 🐢 STEP 2: Background "Play All" Hunt
    if (currentPlatform === 'yt_music' || currentPlatform === 'youtube') {
        generatePlaylistIds(songList);
    }
    
    isProcessing = false;
    elements.generateBtn.disabled = false;
    elements.loader.classList.add('hidden');
}

/**
 * ⚡ STEP 1: Fetch Metadata & Render Card
 */
async function fetchMetadataAndRender(rawQuery) {
    let track = {
        title: rawQuery,
        artist: 'Search Result',
        image: 'https://via.placeholder.com/60/333333/888888?text=?', 
        query: rawQuery 
    };

    try {
        const res = await fetch(`${ITUNES_API}?term=${encodeURIComponent(rawQuery)}&media=music&limit=1`);
        const data = await res.json();
        
        if (data.results.length > 0) {
            const item = data.results[0];
            track.title = item.trackName;
            track.artist = item.artistName;
            track.image = item.artworkUrl60;
            track.query = `${item.artistName} ${item.trackName}`; 
        }
    } catch (e) { }

    renderCard(track);
}

/**
 * 🔗 Link Generator
 */
function getSearchLink(query, platform) {
    const q = encodeURIComponent(query);
    switch (platform) {
        // UPDATED: Spotify link fix
        case 'spotify': return `https://open.spotify.com/search/${q}`;
        case 'yt_music': return `https://music.youtube.com/search?q=${q}`; 
        case 'youtube': return `https://www.youtube.com/results?search_query=${q}`;
        default: return `https://www.youtube.com/results?search_query=${q}`;
    }
}

/**
 * 🐢 STEP 2: Find IDs for "Play All" (Background)
 * UPDATED: Uses iTunes -> Odesli pipeline instead of Piped Swarm
 */
async function generatePlaylistIds(songList) {
    let foundCount = 0;
    elements.playAllSubtext.classList.remove('hidden');
    elements.playAllSubtext.textContent = '⏳ Finding official versions...';
    
    videoIdsForPlaylist = [];

    for (const song of songList) {
        const id = await getYouTubeIdViaOdesli(song);
        
        if (id) {
            videoIdsForPlaylist.push(id);
            foundCount++;
            updatePlayAllVisibility(true);
        }
        
        await delay(250); // Polite rate limiting
    }

    if (foundCount > 0) {
        const ids = videoIdsForPlaylist.join(',');
        const url = `https://www.youtube.com/watch_videos?video_ids=${ids}`;
        elements.playAllBtn.href = url;
        elements.playAllBtn.classList.remove('hidden');
        elements.playAllSubtext.textContent = `✅ Ready (${foundCount}/${songList.length} songs)`;
    } else {
        elements.playAllSubtext.textContent = 'No matches found for Play All.';
        elements.playAllBtn.classList.add('hidden');
    }
}

/**
 * 🛠️ Odesli Resolution (New)
 * Resolves song name -> iTunes -> Apple Music URL -> Odesli -> YouTube ID
 */
async function getYouTubeIdViaOdesli(rawQuery) {
    try {
        // 1. Get accurate metadata from iTunes
        const itunesRes = await fetch(
            `${ITUNES_API}?term=${encodeURIComponent(rawQuery)}&media=music&entity=song&limit=1`
        );
        const itunesData = await itunesRes.json();
        
        if (itunesData.resultCount === 0) return null;
        
        // 2. Get Apple Music URL
        const appleUrl = itunesData.results[0].trackViewUrl;
        
        // 3. Resolve via Odesli (song.link)
        const odesliRes = await fetch(
            `https://api.song.link/v1-alpha.1/links?url=${encodeURIComponent(appleUrl)}&userCountry=US`
        );
        const odesliData = await odesliRes.json();
        
        // 4. Extract YouTube ID
        const ytUrl = odesliData.linksByPlatform.youtube?.url || odesliData.linksByPlatform.youtubeMusic?.url;
        
        if (!ytUrl) return null;
        
        return new URL(ytUrl).searchParams.get('v');
        
    } catch (e) {
        console.warn('Odesli/iTunes failed for:', rawQuery);
        return null;
    }
}

// --- DOM HELPERS ---

function renderCard(track) {
    const li = document.createElement('li');
    li.className = 'track-card';
    li.dataset.query = track.query; 
    li.style.animation = 'fadeIn 0.3s ease';
    
    li.innerHTML = `
        <img src="${track.image}" alt="Art" class="thumb">
        <div class="track-info">
            <div class="track-title" title="${track.title}">${track.title}</div>
            <div class="track-channel">${track.artist}</div>
        </div>
        <a href="${getSearchLink(track.query, currentPlatform)}" target="_blank" class="track-link">Listen</a>
    `;
    
    elements.resultsList.appendChild(li);
    elements.countDisplay.textContent = elements.resultsList.children.length;
}

function regenerateLinks() {
    const cards = document.querySelectorAll('.track-card');
    cards.forEach(card => {
        const query = card.dataset.query;
        const linkBtn = card.querySelector('.track-link');
        linkBtn.href = getSearchLink(query, currentPlatform);
    });

    if (currentPlatform === 'spotify') {
        updatePlayAllVisibility(false);
        elements.playAllSubtext.classList.add('hidden');
    } else {
        if (videoIdsForPlaylist.length > 0) {
            updatePlayAllVisibility(true);
            elements.playAllSubtext.classList.remove('hidden');
        }
    }
}

function updatePlayAllVisibility(visible) {
    if (visible && currentPlatform !== 'spotify') {
        const ids = videoIdsForPlaylist.join(',');
        const url = `https://www.youtube.com/watch_videos?video_ids=${ids}`;
        elements.playAllBtn.href = url;
        elements.playAllBtn.classList.remove('hidden');
    } else {
        elements.playAllBtn.classList.add('hidden');
    }
}

// --- UTILS ---
function parseSongList(text) {
    return text.split(/\r?\n/)
        .map(l => l.replace(/^(\d+\.|-|\*)\s+/, '')) 
        .map(l => l.trim())
        .filter(l => l.length > 0);
}

function showStatus(msg, type) {
    elements.statusMsg.textContent = msg;
    elements.statusMsg.style.color = type === 'error' ? 'var(--error)' : 'var(--accent)';
}
function delay(ms) { return new Promise(r => setTimeout(r, ms)); }
function clearApp() {
    elements.input.value = '';
    elements.resultsList.innerHTML = '';
    elements.resultsSection.classList.add('hidden');
    elements.countDisplay.textContent = '0';
    history.replaceState(null, null, ' '); // Clear hash
    showStatus('');
}

init();
