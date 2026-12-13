// THE PIT - Global Score System
// Handles student progress safely across all stations.

const PIT_SCORE = (() => {
  const MAX_NAME_LENGTH = 40;
  const MAX_SCORE = 1000000000;
  const MAX_LEADERBOARD_ENTRIES = 100;
  const VALID_ACHIEVEMENTS = new Set([
    'first_100', 'score_500', 'score_1000', 'all_stations',
    'vocab_master', 'writer', 'reader', 'challenger', 'streak_10'
  ]);
  const STATION_DEFAULTS = {
    vocabulary: { score: 0, sessions: 0, bestStreak: 0 },
    writing: { score: 0, sessions: 0, tasksCompleted: 0 },
    reading: { score: 0, sessions: 0, textsRead: 0, bestStreak: 0 },
    grammar: { score: 0, sessions: 0, exercisesDone: 0 },
    listening: { score: 0, sessions: 0, audioCompleted: 0, exercises: 0 },
    speaking: { score: 0, sessions: 0, dialogues: 0 },
    games: { score: 0, sessions: 0, gamesWon: 0 },
    funnycorner: { score: 0, sessions: 0, learned: 0 },
    challenge: { score: 0, sessions: 0, completed: 0 }
  };
  const DAILY_STATIONS = Object.keys(STATION_DEFAULTS);
  const memoryStorage = new Map();

  function localDateKey() {
    const now = new Date();
    return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
  }

  function readDailyCircuit() {
    const value = readJSON('pitDailyCircuit', null);
    if (!value || value.date !== localDateKey() || !Array.isArray(value.stations)) return { date: localDateKey(), stations: [] };
    return { date: value.date, stations: [...new Set(value.stations.filter(key => DAILY_STATIONS.includes(key)))].slice(0, DAILY_STATIONS.length) };
  }

  function cleanName(value) {
    if (typeof value !== 'string') return '';
    return value.normalize('NFC').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, MAX_NAME_LENGTH);
  }

  function safeCount(value) {
    return Number.isSafeInteger(value) && value >= 0 ? Math.min(value, MAX_SCORE) : 0;
  }

  function storageGet(key) {
    try {
      const value = globalThis.localStorage.getItem(key);
      return value === null && memoryStorage.has(key) ? memoryStorage.get(key) : value;
    } catch (error) {
      return memoryStorage.has(key) ? memoryStorage.get(key) : null;
    }
  }

  function storageSet(key, value) {
    const text = String(value);
    memoryStorage.set(key, text);
    try {
      globalThis.localStorage.setItem(key, text);
      return true;
    } catch (error) {
      return false;
    }
  }

  function storageRemove(key) {
    memoryStorage.delete(key);
    try {
      globalThis.localStorage.removeItem(key);
      return true;
    } catch (error) {
      return false;
    }
  }

  function isStorageAvailable() {
    const key = '__the_pit_storage_check__';
    try {
      globalThis.localStorage.setItem(key, '1');
      globalThis.localStorage.removeItem(key);
      return true;
    } catch (error) {
      return false;
    }
  }

  function defaultPlayer() {
    return {
      name: '',
      totalScore: 0,
      stations: Object.fromEntries(Object.entries(STATION_DEFAULTS).map(([key, stats]) => [key, { ...stats }])),
      achievements: [],
      lastActive: null
    };
  }

  function normalizePlayer(value) {
    const player = defaultPlayer();
    if (!value || typeof value !== 'object' || Array.isArray(value)) return player;

    player.name = cleanName(value.name);
    player.stations = Object.fromEntries(Object.entries(STATION_DEFAULTS).map(([station, defaults]) => {
      const source = value.stations && typeof value.stations === 'object' ? value.stations[station] : null;
      const stats = { ...defaults };
      if (source && typeof source === 'object' && !Array.isArray(source)) {
        Object.keys(defaults).forEach(key => { stats[key] = safeCount(source[key]); });
      }
      return [station, stats];
    }));
    player.totalScore = Object.values(player.stations).reduce((sum, station) => sum + station.score, 0);
    player.achievements = Array.isArray(value.achievements)
      ? [...new Set(value.achievements.filter(id => VALID_ACHIEVEMENTS.has(id)))]
      : [];
    player.lastActive = typeof value.lastActive === 'string' && Number.isFinite(Date.parse(value.lastActive))
      ? new Date(value.lastActive).toISOString()
      : null;
    return player;
  }

  function readJSON(key, fallback) {
    const raw = storageGet(key);
    if (!raw) return fallback;
    try { return JSON.parse(raw); }
    catch (error) { storageRemove(key); return fallback; }
  }

  function normalizeLeaderboardEntry(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const name = cleanName(value.name);
    if (!name || !Number.isSafeInteger(value.score) || value.score < 0 || value.score > MAX_SCORE) return null;
    const stations = {};
    if (value.stations && typeof value.stations === 'object' && !Array.isArray(value.stations)) {
      Object.keys(STATION_DEFAULTS).forEach(key => {
        if (Object.prototype.hasOwnProperty.call(value.stations, key)) stations[key] = safeCount(value.stations[key]);
      });
    }
    const time = typeof value.date === 'string' && Number.isFinite(Date.parse(value.date))
      ? new Date(value.date).toISOString()
      : new Date().toISOString();
    return { name, score: value.score, stations, date: time };
  }

  function encodeUtf8Base64(value) {
    const bytes = new TextEncoder().encode(value);
    let binary = '';
    bytes.forEach(byte => { binary += String.fromCharCode(byte); });
    return btoa(binary);
  }

  function decodeUtf8Base64(value) {
    const binary = atob(value.replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  }

  return {
    storage: { get: storageGet, set: storageSet, remove: storageRemove },
    isStorageAvailable,
    cleanName,

    getPlayer() {
      return normalizePlayer(readJSON('pitPlayer', null));
    },

    savePlayer(value) {
      const player = normalizePlayer(value);
      player.lastActive = new Date().toISOString();
      player.totalScore = Object.values(player.stations).reduce((sum, station) => sum + station.score, 0);
      storageSet('pitPlayer', JSON.stringify(player));
      return player;
    },

    setName(name) {
      const player = this.getPlayer();
      player.name = cleanName(name);
      return this.savePlayer(player);
    },

    addScore(station, points) {
      const player = this.getPlayer();
      const amount = safeCount(points);
      if (player.stations[station]) {
        player.stations[station].score = Math.min(MAX_SCORE, player.stations[station].score + amount);
        player.stations[station].sessions = Math.min(MAX_SCORE, player.stations[station].sessions + 1);
        const daily = readDailyCircuit();
        if (!daily.stations.includes(station)) daily.stations.push(station);
        storageSet('pitDailyCircuit', JSON.stringify(daily));
      }
      const saved = this.savePlayer(player);
      this.checkAchievements(saved);
      return this.getPlayer();
    },

    getDailyProgress() {
      const daily = readDailyCircuit();
      return { count: daily.stations.length, goal: 3, stations: daily.stations, complete: daily.stations.length >= 3 };
    },

    getNextDailyStation() {
      const daily = readDailyCircuit();
      return DAILY_STATIONS.find(key => !daily.stations.includes(key)) || DAILY_STATIONS[0];
    },

    updateStation(station, stats) {
      const player = this.getPlayer();
      if (player.stations[station] && stats && typeof stats === 'object' && !Array.isArray(stats)) {
        Object.keys(STATION_DEFAULTS[station]).forEach(key => {
          if (Object.prototype.hasOwnProperty.call(stats, key)) player.stations[station][key] = safeCount(stats[key]);
        });
      }
      return this.savePlayer(player);
    },

    getLeaderboard() {
      const raw = readJSON('pitLeaderboard', []);
      if (!Array.isArray(raw)) return [];
      const unique = new Map();
      raw.slice(0, MAX_LEADERBOARD_ENTRIES * 2).forEach(item => {
        const entry = normalizeLeaderboardEntry(item);
        if (entry && !unique.has(entry.name.toLocaleLowerCase())) unique.set(entry.name.toLocaleLowerCase(), entry);
      });
      return [...unique.values()].sort((a, b) => b.score - a.score).slice(0, MAX_LEADERBOARD_ENTRIES);
    },

    saveToLeaderboard() {
      const player = this.getPlayer();
      if (!player.name) return;
      const board = this.getLeaderboard();
      const entry = {
        name: player.name,
        score: player.totalScore,
        stations: Object.fromEntries(Object.entries(player.stations).map(([key, stats]) => [key, stats.score])),
        date: new Date().toISOString()
      };
      const index = board.findIndex(item => item.name.toLocaleLowerCase() === player.name.toLocaleLowerCase());
      if (index >= 0) board[index] = entry;
      else board.push(entry);
      board.sort((a, b) => b.score - a.score);
      storageSet('pitLeaderboard', JSON.stringify(board.slice(0, MAX_LEADERBOARD_ENTRIES)));
    },

    exportCode() {
      const player = this.getPlayer();
      const data = {
        n: player.name,
        s: player.totalScore,
        st: Object.fromEntries(Object.entries(player.stations).map(([key, stats]) => [key, stats.score])),
        a: player.achievements,
        d: new Date().toISOString()
      };
      return encodeUtf8Base64(JSON.stringify(data));
    },

    importCode(code) {
      try {
        const input = typeof code === 'string' ? code.trim() : '';
        if (!input || input.length > 4096 || !/^[A-Za-z0-9+/_=-]+$/.test(input)) return false;
        const data = JSON.parse(decodeUtf8Base64(input));
        const name = cleanName(data && data.n);
        if (!name || !Number.isSafeInteger(data.s) || data.s < 0 || data.s > MAX_SCORE) return false;
        const entry = normalizeLeaderboardEntry({ name, score: data.s, stations: data.st, date: data.d });
        if (!entry) return false;
        const board = this.getLeaderboard();
        const index = board.findIndex(item => item.name.toLocaleLowerCase() === name.toLocaleLowerCase());
        if (index >= 0) {
          if (entry.score > board[index].score) board[index] = entry;
        } else {
          board.push(entry);
        }
        board.sort((a, b) => b.score - a.score);
        storageSet('pitLeaderboard', JSON.stringify(board.slice(0, MAX_LEADERBOARD_ENTRIES)));
        return name;
      } catch (error) {
        return false;
      }
    },

    checkAchievements(player) {
      const current = normalizePlayer(player);
      const achievements = [
        { id: 'first_100', condition: p => p.totalScore >= 100 },
        { id: 'score_500', condition: p => p.totalScore >= 500 },
        { id: 'score_1000', condition: p => p.totalScore >= 1000 },
        { id: 'all_stations', condition: p => Object.values(p.stations).every(s => s.sessions > 0) },
        { id: 'vocab_master', condition: p => p.stations.vocabulary.score >= 200 },
        { id: 'writer', condition: p => p.stations.writing.tasksCompleted >= 10 },
        { id: 'reader', condition: p => p.stations.reading.textsRead >= 5 },
        { id: 'challenger', condition: p => p.stations.challenge.completed >= 5 },
        { id: 'streak_10', condition: p => Object.values(p.stations).some(s => s.bestStreak >= 10) }
      ];
      achievements.forEach(item => {
        if (!current.achievements.includes(item.id) && item.condition(current)) current.achievements.push(item.id);
      });
      this.savePlayer(current);
      this.saveToLeaderboard();
      return current;
    },

    reset() {
      storageRemove('pitPlayer');
    }
  };
})();

// Export for use in stations and lightweight Node-based checks.
if (typeof module !== 'undefined' && module.exports) module.exports = PIT_SCORE;

/* 2026 centered nonagon hub enhancement */
(function(){
  if (typeof document === 'undefined') return;
  function installDeviceStyles(){
    if(document.getElementById('pit-device-styles')) return;
    const style=document.createElement('style');
    style.id='pit-device-styles';
    style.textContent='@media(max-width:760px){button,select,input[type=button],input[type=submit]{min-height:44px;touch-action:manipulation}input,textarea,select{font-size:16px!important}.pit-hub-link{min-height:44px}}';
    document.head.appendChild(style);
  }
  function showStorageNotice(){
    if(PIT_SCORE.isStorageAvailable() || document.querySelector('.pit-storage-notice')) return;
    const notice=document.createElement('div');
    notice.className='pit-storage-notice';
    notice.setAttribute('role','status');
    notice.textContent='Browser storage is blocked. You can continue playing, but scores and progress may not survive leaving this page.';
    const style=document.createElement('style');
    style.textContent='.pit-storage-notice{position:sticky;top:0;z-index:20000;padding:12px 16px;background:#fff3cd;color:#493b12;border-bottom:1px solid #e6ca82;text-align:center;font:600 14px/1.45 system-ui,sans-serif}';
    document.head.appendChild(style);
    document.body.prepend(notice);
  }
  function buildNonagonHub(){
    const view=document.getElementById('view-stations');
    if(!view || view.dataset.nonagonReady==='1') return;
    const grids=[...view.querySelectorAll('.stations-grid')];
    const cards=grids.flatMap(g=>[...g.querySelectorAll('.station-card')]);
    if(cards.length!==9) return;

    const arena=document.createElement('div');
    arena.className='pit-arena';
    arena.setAttribute('data-testid','nonagon-hub');

    const core=document.createElement('div');
    core.className='pit-core';
    core.innerHTML='<div><strong id="pitCoreScore">0</strong><span>Total Score</span><small><b id="pitCoreVisited">0</b> / 9 stations visited</small></div>';
    arena.appendChild(core);

    cards.forEach((card,i)=>{
      card.classList.add('s'+(i+1));
      arena.appendChild(card);
    });

    const firstGrid=grids[0];
    firstGrid.parentNode.insertBefore(arena,firstGrid);
    grids.forEach(g=>g.remove());
    [...view.querySelectorAll('.section-title')].forEach(t=>t.remove());

    const banner=view.querySelector('.score-banner');
    const progress=view.querySelector('.global-progress');
    if(banner) banner.style.display='none';
    if(progress) progress.style.maxWidth='760px',progress.style.margin='0 auto 26px';

    function syncCore(){
      const total=document.getElementById('totalScore');
      const visited=document.getElementById('stationsVisited');
      const cScore=document.getElementById('pitCoreScore');
      const cVisited=document.getElementById('pitCoreVisited');
      if(total&&cScore) cScore.textContent=total.textContent;
      if(visited&&cVisited) cVisited.textContent=visited.textContent;
    }
    syncCore();
    new MutationObserver(syncCore).observe(view,{subtree:true,characterData:true,childList:true});
    view.dataset.nonagonReady='1';
  }

  if(document.readyState==='loading'){
    document.addEventListener('DOMContentLoaded',buildNonagonHub);
    document.addEventListener('DOMContentLoaded',installDeviceStyles);
    document.addEventListener('DOMContentLoaded',showStorageNotice);
  } else {
    buildNonagonHub();
    installDeviceStyles();
    showStorageNotice();
  }
})();
