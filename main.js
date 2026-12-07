// Smite Track
// - un navigateur caché ouvre ta page SmiteSource (avec tes cookies, donc le captcha ne revient que rarement)
// - quand une partie est en cours, il ouvre le "live match" et lit les 10 joueurs
// - une petite fenêtre (setup.html) permet de coller le profil à suivre et de changer de compte en un clic
// - un overlay transparent (que la souris traverse) affiche rang / plateforme / groupe sous chaque portrait

const { app, BrowserWindow, globalShortcut, screen, Tray, Menu, nativeImage, ipcMain, Notification, desktopCapturer, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { execFile } = require('child_process');
const parser = require('./parser');
const gods = require('./gods');

// Cache du navigateur intégré plafonné (la page SmiteSource est rechargée régulièrement)
app.commandLine.appendSwitch('disk-cache-size', String(40 * 1024 * 1024));

const CONFIG_PATH = path.join(__dirname, 'config.json');
const LOG_PATH = path.join(__dirname, 'debug-log.txt');

let config = loadConfig();
let overlayWin = null;
let scraperWin = null;
let setupWin = null;
let tray = null;

const state = {
  status: 'idle',          // idle | waiting | partial | complete | captcha | error
  message: '',
  gameSec: null,
  players: [],
  signature: null,         // identifie la partie (dieux joués)
  incompleteTries: 0,
  visible: true,
  hiding: false,           // animation de sortie en cours
  autoHide: null,          // { until, total } : chrono de masquage automatique
  autoHideDone: false,     // déjà masqué une fois pour cette partie
  msgKey: null,
  msgArgs: [],
  history: null,           // { rank, rankImg, games:[{god, godImg, win, delta, srAfter, kda}] } : 5 dernières parties
  calibrate: false,
  edit: false,             // mode édition : on déplace / redimensionne à la souris
  hideBadges: false,       // masqués par le raccourci "badges"
  hideHistory: false,      // masqué par le raccourci "historique"
  rolesMissing: false,     // SmiteSource n'a pas (encore) les rôles : on continue de relire
  match: { ally: null, enemy: null }   // ordre des dieux reconnu sur l'écran, par équipe
};

let loopTimer = null;
let historyNext = 0;          // prochaine lecture de l'historique (ms)
let historyPostMatch = false; // juste après une partie : on relit encore une fois quelques minutes plus tard
let busy = false;

// ---------------------------------------------------------------- utilitaires

function loadConfig() {
  // Premier lancement (version GitHub) : config.json est créé à partir de config.example.json
  const ex = path.join(__dirname, 'config.example.json');
  if (!fs.existsSync(CONFIG_PATH) && fs.existsSync(ex)) { try { fs.copyFileSync(ex, CONFIG_PATH); } catch (e) {} }
  try {
    return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
  } catch (e) {
    log('Config illisible : ' + e.message);
    return {};
  }
}

function saveConfig() {
  try {
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2) + '\n');
  } catch (e) {
    log('Config : enregistrement impossible (' + e.message + ')');
  }
}

function log(msg) {
  const line = new Date().toISOString().replace('T', ' ').slice(0, 19) + '  ' + msg + '\n';
  try {
    fs.appendFileSync(LOG_PATH, line);
    const st = fs.statSync(LOG_PATH);
    if (st.size > 500 * 1024) fs.writeFileSync(LOG_PATH, line);
  } catch (e) { /* ignore */ }
  console.log(line.trim());
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

const VERSION = (() => { try { return require('./package.json').version; } catch (e) { return ''; } })();
const DEFAULT_HOTKEY = 'Control+Shift+F10';
// Raccourcis par défaut (une valeur vide dans config.hotkeys = raccourci désactivé)
const HOTKEY_DEFAULTS = { toggle: DEFAULT_HOTKEY, toggleBadges: 'Control+Shift+F8', toggleHistory: 'Control+Shift+F9', edit: 'Control+Shift+F11' };
const hotkeyOf = a => { const v = (config.hotkeys || {})[a]; return v === undefined || v === null ? HOTKEY_DEFAULTS[a] : v; };
const LAYOUT_EDIT_KEYS = ['allyDX', 'allyDY', 'allyScale', 'enemyDX', 'enemyDY', 'enemyScale', 'historyRight', 'historyBottom', 'historyScale', 'historyShape'];
const DEFAULT_GROUP_COLORS = ['#3b82f6', '#22c55e', '#f5c542', '#a855f7', '#ec4899', '#16c8d4'];
const validGroupColors = a => Array.isArray(a) && a.length >= 1 && a.length <= 12 && a.every(c => /^#[0-9a-f]{6}$/i.test(c)) ? a.map(c => c.toLowerCase()) : null;

// Textes de l'appli (menu, messages en jeu) en français, anglais, espagnol
const I18N = {
  fr: {
    noProfile: 'Aucun profil suivi : colle ton lien SmiteSource', noProfileShort: 'Aucun profil suivi',
    noResponse: 'SmiteSource ne répond pas', captcha: 'Captcha SmiteSource : coche la case dans la fenêtre SmiteSource',
    incomplete: 'Page SmiteSource incomplète', noMatch: 'Pas de partie en cours', gameClosed: 'En veille : Smite 2 n’est pas lancé',
    matchFound: 'Partie détectée : SmiteSource publie les joueurs vers 5 min de jeu', waitingData: 'En attente des données SmiteSource',
    partial: 'Données partielles ({0}/10)', error: 'Erreur : {0}',
    notifyTitle: 'Vérification SmiteSource', notifyBody: 'Coche la case dans la fenêtre SmiteSource (elle vient de s’ouvrir).',
    complete: 'Rangs affichés', captchaShort: 'Captcha à valider',
    trayStatus: 'État : ', trayTracking: 'Suivi : ', trayNone: 'aucun profil', traySettings: 'Réglages / changer de compte',
    trayHide: 'Masquer l’overlay', trayShow: 'Afficher l’overlay', trayRefresh: 'Rafraîchir maintenant',
    trayOpen: 'Ouvrir SmiteSource (captcha)', trayCalib: 'Mode réglage des positions', trayCalibQuit: 'Quitter le mode réglage', trayEdit: 'Mode édition (déplacer / redimensionner)', trayEditQuit: 'Terminer le mode édition', trayBadges: 'Badges seuls', trayHistory: 'Historique seul',
    trayReload: 'Recharger config.json', trayQuit: 'Quitter'
  },
  en: {
    noProfile: 'No profile tracked: paste your SmiteSource link', noProfileShort: 'No profile tracked',
    noResponse: 'SmiteSource is not responding', captcha: 'SmiteSource captcha: tick the box in the SmiteSource window',
    incomplete: 'SmiteSource page incomplete', noMatch: 'No match in progress', gameClosed: 'Sleeping: Smite 2 is not running',
    matchFound: 'Match found: SmiteSource publishes players around 5 min in', waitingData: 'Waiting for SmiteSource data',
    partial: 'Partial data ({0}/10)', error: 'Error: {0}',
    notifyTitle: 'SmiteSource check', notifyBody: 'Tick the box in the SmiteSource window (it just opened).',
    complete: 'Ranks shown', captchaShort: 'Captcha needed',
    trayStatus: 'Status: ', trayTracking: 'Tracking: ', trayNone: 'no profile', traySettings: 'Settings / switch account',
    trayHide: 'Hide overlay', trayShow: 'Show overlay', trayRefresh: 'Refresh now',
    trayOpen: 'Open SmiteSource (captcha)', trayCalib: 'Position calibration mode', trayCalibQuit: 'Leave calibration mode', trayEdit: 'Edit mode (move / resize)', trayEditQuit: 'Finish edit mode', trayBadges: 'Badges only', trayHistory: 'History only',
    trayReload: 'Reload config.json', trayQuit: 'Quit'
  },
  es: {
    noProfile: 'Ningún perfil seguido: pega tu enlace de SmiteSource', noProfileShort: 'Ningún perfil seguido',
    noResponse: 'SmiteSource no responde', captcha: 'Captcha de SmiteSource: marca la casilla en la ventana de SmiteSource',
    incomplete: 'Página de SmiteSource incompleta', noMatch: 'No hay partida en curso', gameClosed: 'En espera: Smite 2 no está abierto',
    matchFound: 'Partida detectada: SmiteSource publica los jugadores hacia el min 5', waitingData: 'Esperando datos de SmiteSource',
    partial: 'Datos parciales ({0}/10)', error: 'Error: {0}',
    notifyTitle: 'Verificación de SmiteSource', notifyBody: 'Marca la casilla en la ventana de SmiteSource (acaba de abrirse).',
    complete: 'Rangos mostrados', captchaShort: 'Captcha pendiente',
    trayStatus: 'Estado: ', trayTracking: 'Siguiendo: ', trayNone: 'ningún perfil', traySettings: 'Ajustes / cambiar de cuenta',
    trayHide: 'Ocultar overlay', trayShow: 'Mostrar overlay', trayRefresh: 'Actualizar ahora',
    trayOpen: 'Abrir SmiteSource (captcha)', trayCalib: 'Modo ajuste de posiciones', trayCalibQuit: 'Salir del modo ajuste', trayEdit: 'Modo edición (mover / redimensionar)', trayEditQuit: 'Terminar el modo edición', trayBadges: 'Solo insignias', trayHistory: 'Solo historial',
    trayReload: 'Recargar config.json', trayQuit: 'Salir'
  }
};

function T(key, ...args) {
  const d = I18N[config.lang] || I18N.fr;
  const txt = d[key] != null ? d[key] : (I18N.fr[key] != null ? I18N.fr[key] : key);
  return txt.replace(/\{(\d)\}/g, (_, i) => args[i] != null ? args[i] : '');
}

function fnSource(fn) { return '(' + fn.toString() + ')()'; }

async function runInPage(fn) {
  if (!scraperWin || scraperWin.isDestroyed()) return null;
  try {
    return await scraperWin.webContents.executeJavaScript(fnSource(fn), true);
  } catch (e) {
    log('Erreur script page : ' + e.message);
    return null;
  }
}

async function waitFor(fn, predicate, timeoutMs, stepMs = 500) {
  const end = Date.now() + timeoutMs;
  let last = null;
  while (Date.now() < end) {
    last = await runInPage(fn);
    if (last && predicate(last)) return last;
    await sleep(stepMs);
  }
  return last;
}

function profileUrl() {
  return `https://smitesource.com/player/${encodeURIComponent(config.playerId || '')}`;
}

// ---------------------------------------------------------------- fenêtres

function createOverlay() {
  const d = screen.getPrimaryDisplay();
  overlayWin = new BrowserWindow({
    x: d.bounds.x,
    y: d.bounds.y,
    width: d.bounds.width,
    height: d.bounds.height,
    transparent: true,
    frame: false,
    resizable: false,
    movable: false,
    skipTaskbar: true,
    focusable: false,
    hasShadow: false,
    alwaysOnTop: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      backgroundThrottling: false
    }
  });
  overlayWin.setIgnoreMouseEvents(true, { forward: false });
  overlayWin.setAlwaysOnTop(true, 'screen-saver');
  overlayWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  overlayWin.loadFile(path.join(__dirname, 'overlay.html'));
  overlayWin.once('ready-to-show', () => {
    overlayWin.showInactive();
    pushState();
  });
  // Certains jeux repassent devant : on réaffirme le "toujours au premier plan"
  setInterval(() => {
    if (overlayWin && !overlayWin.isDestroyed() && state.visible) {
      overlayWin.setAlwaysOnTop(true, 'screen-saver');
      overlayWin.moveTop();
    }
  }, 5000);
}

function createScraper() {
  scraperWin = new BrowserWindow({
    width: 1100,
    height: 850,
    show: false,
    title: 'SmiteSource — Smite Track',
    icon: path.join(__dirname, 'icon.png'),
    autoHideMenuBar: true,
    backgroundColor: '#0b0d16',
    webPreferences: {
      partition: 'persist:smitesource',   // garde les cookies (connexion + validation Cloudflare)
      backgroundThrottling: false
    }
  });
  const ses = scraperWin.webContents.session;
  // Vide le cache au démarrage (les cookies, donc la validation Cloudflare, sont conservés)
  ses.clearCache().catch(() => {});
  ses.clearCodeCaches({}).catch(() => {});
  setInterval(() => ses.clearCodeCaches({}).catch(() => {}), 60 * 60 * 1000);
  // User agent "Chrome normal" (sans la mention Electron)
  ses.setUserAgent(ses.getUserAgent().replace(/\s?Electron\/\S+/, '').replace(/\s?smite-(rank-overlay|track)\/\S+/i, '').replace(/\s?Smite Track\/\S+/i, ''));
  scraperWin.on('close', e => {
    // On ne détruit pas la fenêtre : on la cache
    if (!app.isQuitting) { e.preventDefault(); scraperWin.hide(); }
  });
}

function showTrackerWindow() {
  if (!scraperWin) return;
  const wasHidden = !scraperWin.isVisible();
  scraperWin.show();
  scraperWin.focus();
  // En veille la page est vide (about:blank) : on ouvre alors le profil suivi.
  // Sinon, la case Cloudflare se prépare mal dans une fenêtre cachée (page blanche) :
  // on recharge la page une fois la fenêtre visible pour qu'elle s'affiche correctement.
  const onSite = /^https:\/\/([a-z0-9-]+\.)?smitesource\.com\//i.test(scraperWin.webContents.getURL());
  if (!onSite || wasHidden) setTimeout(() => {
    if (!scraperWin || scraperWin.isDestroyed()) return;
    if (onSite) scraperWin.webContents.reload();
    else scraperWin.loadURL(config.playerId ? profileUrl() : 'https://smitesource.com/').catch(e => log('loadURL : ' + e.message));
  }, 300);
}

// ---------------------------------------------------------------- fenêtre "profil" (pop-up)

function profilesPayload() {
  const L = config.layout || {};
  return {
    profiles: config.profiles || [],
    activeId: config.playerId || '',
    accent: config.accent || '#e0102f',
    lang: config.lang || 'fr',
    hotkey: hotkeyOf('toggle'),
    hotkeys: Object.fromEntries(Object.keys(HOTKEY_DEFAULTS).map(a => [a, hotkeyOf(a)])),
    hotkeyDefaults: HOTKEY_DEFAULTS,
    autoHideSec: config.autoHideSec || 0,
    animations: config.animations !== false,
    opacity: config.opacity || 90,
    badgeScale: L.badgeScale || 1,
    showParty: config.showParty !== false,
    showPlatform: config.showPlatform !== false,
    groupColors: validGroupColors(config.groupColors) || DEFAULT_GROUP_COLORS,
    srEstimate: config.srEstimate !== false,
    showHistory: config.showHistory !== false,
    srEstimateAll: !!config.srEstimateAll,
    sleepWhenGameClosed: config.sleepWhenGameClosed !== false,
    maximized: !!(setupWin && !setupWin.isDestroyed() && (setupWin.isMaximized() || setupWin.isFullScreen())),
    version: VERSION
  };
}

function sendToSetup(channel, data) {
  if (setupWin && !setupWin.isDestroyed()) setupWin.webContents.send(channel, data);
}

function showSetup() {
  if (setupWin && !setupWin.isDestroyed()) {
    if (setupWin.isMinimized()) setupWin.restore();
    setupWin.show();
    setupWin.focus();
    return;
  }
  setupWin = new BrowserWindow({
    width: 760,
    height: 540,
    minWidth: 700,
    minHeight: 480,
    frame: false,
    transparent: true,
    resizable: true,
    maximizable: true,
    fullscreenable: true,
    show: false,
    title: 'Smite Track',
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'setup-preload.js') }
  });
  setupWin.loadFile(path.join(__dirname, 'setup.html'));
  setupWin.once('ready-to-show', () => setupWin.show());
  setupWin.on('closed', () => { setupWin = null; });
  const sendMax = () => sendToSetup('profiles', profilesPayload());
  for (const ev of ['maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen']) setupWin.on(ev, sendMax);
}

function activateProfile(id) {
  const p = (config.profiles || []).find(x => x.id === id);
  if (!p) return;
  config.playerId = p.id;
  config.playerName = p.name || '';
  saveConfig();
  log('Profil suivi : ' + (p.name || p.id) + ' — ' + profileUrl());
  state.history = null; historyNext = 0;
  sendToSetup('profiles', profilesPayload());
  resetMatch();
  cycle(true);
}

function setupIpc() {
  ipcMain.on('setup-ready', () => {
    sendToSetup('profiles', profilesPayload());
    sendToSetup('status', { status: state.status, label: statusLabel() });
  });
  ipcMain.on('profile-add', (_e, p) => {
    if (!p || !/^[0-9a-f-]{36}$/i.test(p.id || '')) return;
    config.profiles = config.profiles || [];
    const existing = config.profiles.find(x => x.id === p.id);
    if (existing) { if (p.name) existing.name = p.name; }
    else config.profiles.push({ id: p.id, name: p.name || '' });
    activateProfile(p.id);
  });
  ipcMain.on('profile-select', (_e, id) => { if (id !== config.playerId) activateProfile(id); });
  ipcMain.on('profile-remove', (_e, id) => {
    config.profiles = (config.profiles || []).filter(x => x.id !== id);
    if (config.playerId === id) {
      const next = config.profiles[0];
      config.playerId = next ? next.id : '';
      config.playerName = next ? next.name || '' : '';
      resetMatch();
      if (next) cycle(true); else setStatus('error', 'noProfileShort');
    }
    saveConfig();
    sendToSetup('profiles', profilesPayload());
  });
  ipcMain.on('open-source', showTrackerWindow);
  ipcMain.on('set-accent', (_e, c) => {
    if (!/^#[0-9a-f]{6}$/i.test(c || '')) return;
    config.accent = c.toLowerCase();
    saveConfig();
    sendToSetup('profiles', profilesPayload());
    pushState();                       // l'overlay change de couleur tout de suite
  });
  ipcMain.on('set-setting', (_e, m) => {
    if (!m) return;
    const { key, value } = m;
    const num = (v, lo, hi) => typeof v === 'number' && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null;
    if (key === 'autoHideSec') { const v = num(value, 0, 120); if (v == null) return; config.autoHideSec = Math.round(v); if (!v) cancelAutoHide(); }
    else if (key === 'opacity') { const v = num(value, 30, 100); if (v == null) return; config.opacity = Math.round(v); }
    else if (key === 'badgeScale') { const v = num(value, 0.5, 2); if (v == null) return; config.layout = config.layout || {}; config.layout.badgeScale = Math.round(v * 100) / 100; }
    else if (key === 'groupColors') {
      const v = validGroupColors(value); if (!v) return;
      config.groupColors = v;
    }
    else if (key === 'sleepWhenGameClosed') {
      if (typeof value !== 'boolean') return;
      config.sleepWhenGameClosed = value;
      saveConfig();
      cycle(true);
    }
    else if (['animations', 'showParty', 'showPlatform', 'srEstimate', 'srEstimateAll', 'showHistory'].includes(key)) {
      if (typeof value !== 'boolean') return;
      config[key] = value;
      if (key === 'showPlatform' && value) loadPlatforms();
      if (key === 'showHistory' && value) { historyNext = 0; if (state.status !== 'complete') cycle(true); }
    }
    else if (key === 'lang') {
      if (!I18N[value]) return;
      config.lang = value;
      if (state.msgKey) state.message = T(state.msgKey, ...state.msgArgs);
    }
    else return;
    saveConfig();
    sendToSetup('profiles', profilesPayload());
    pushState();
  });
  // Pendant que l'utilisateur tape son nouveau raccourci, on coupe l'ancien (sinon il masquerait l'overlay)
  ipcMain.on('hotkey-capture', (_e, on) => { if (on) globalShortcut.unregisterAll(); else registerHotkeys(); });
  // { action, acc } : acc vide = désactiver ce raccourci
  ipcMain.on('set-hotkey', (_e, arg) => {
    const action = typeof arg === 'string' ? 'toggle' : (arg && arg.action);
    const acc = typeof arg === 'string' ? arg : (arg && arg.acc);
    if (!HOTKEY_DEFAULTS[action]) return;
    const old = hotkeyOf(action);
    let ok = false, reason = 'taken';
    globalShortcut.unregisterAll();
    if (acc === '') ok = true;
    else if (typeof acc === 'string' && /^[\w+`\-=,.\/;'\[\]\\]{1,40}$/.test(acc)) {
      const dup = Object.keys(HOTKEY_DEFAULTS).find(o => o !== action && hotkeyOf(o) && hotkeyOf(o).toLowerCase() === acc.toLowerCase());
      if (dup) reason = 'dup';
      else {
        try { ok = globalShortcut.register(acc, () => {}); } catch (e) { ok = false; }
        if (ok) globalShortcut.unregister(acc);
      }
    }
    if (ok) {
      config.hotkeys = Object.assign({}, config.hotkeys, { [action]: acc });
      saveConfig();
      log('Nouveau raccourci (' + action + ') : ' + (acc || 'aucun'));
    } else log('Raccourci refusé (' + action + ') : ' + acc);
    registerHotkeys();
    updateTray();
    sendToSetup('hotkey-result', { ok, action, reason, hotkey: ok ? acc : old });
    sendToSetup('profiles', profilesPayload());
  });
  // Mode édition : l'overlay envoie les nouvelles positions / tailles
  ipcMain.on('overlay-layout', (_e, patch) => {
    if (!patch || typeof patch !== 'object') return;
    const lay = Object.assign({}, config.layout);
    for (const k of LAYOUT_EDIT_KEYS) {
      if (!(k in patch)) continue;
      const v = patch[k];
      if (v === null) delete lay[k];
      else if (typeof v === 'number' && isFinite(v) && Math.abs(v) < 10000) lay[k] = Math.round(v * 100) / 100;
      else if (k === 'historyShape' && ['row', 'square', 'column'].includes(v)) lay[k] = v;
    }
    config.layout = lay;
    saveConfig();
    pushState();
  });
  ipcMain.on('overlay-edit-done', () => { if (state.edit) toggleEdit(); });
  ipcMain.on('calibrate', toggleCalibrate);
  ipcMain.on('about-action', (_e, a) => {
    if (a === 'refresh') cycle(true);
    else if (a === 'profile' && config.playerId) shell.openExternal(profileUrl());
    else if (a === 'calib') toggleCalibrate();
    else if (a === 'edit') toggleEdit();
    else if (a === 'folder') shell.openPath(__dirname);
    else if (a === 'log') shell.openPath(LOG_PATH);
    else if (a === 'quit') { app.isQuitting = true; app.quit(); }
  });
  ipcMain.on('setup-maximize', () => {
    if (!setupWin) return;
    if (setupWin.isFullScreen()) setupWin.setFullScreen(false);
    else if (setupWin.isMaximized()) setupWin.unmaximize();
    else setupWin.maximize();
  });
  ipcMain.on('setup-fullscreen', () => { if (setupWin) setupWin.setFullScreen(!setupWin.isFullScreen()); });
  ipcMain.on('setup-minimize', () => setupWin && setupWin.minimize());
  ipcMain.on('setup-close', () => setupWin && setupWin.close());
}

function resetMatch() {
  state.players = [];
  state.signature = null;
  state.incompleteTries = 0;
  state.rolesMissing = false;
  state.match = { ally: null, enemy: null };
  state.gameSec = null;
  state.autoHideDone = false;
  cancelAutoHide();
}

function pushState() {
  if (!overlayWin || overlayWin.isDestroyed()) return;
  const d = screen.getPrimaryDisplay();
  overlayWin.webContents.send('state', {
    ...state,
    config,
    screenWidth: d.bounds.width,
    screenHeight: d.bounds.height
  });
  updateTray();
  sendToSetup('status', { status: state.status, label: statusLabel() });
}

// key = clé de traduction (I18N), args = valeurs à insérer
function setStatus(status, key, ...args) {
  const message = key ? T(key, ...args) : '';
  if (status !== state.status || message !== state.message) {
    log(`État : ${status}${message ? ' — ' + message : ''}`);
  }
  state.status = status;
  state.msgKey = key || null;
  state.msgArgs = args;
  state.message = message;
  pushState();
}

// ---------------------------------------------------------------- Smite 2 lancé ?
// Tant que le jeu est fermé, l'appli ne contacte pas SmiteSource (elle regarde juste la liste des programmes).
const GAME_PROCESS = /^"?hemingway/im;    // Smite 2 : Hemingway.exe / Hemingway-Win64-Shipping.exe

function gameRunning() {
  if (config.sleepWhenGameClosed === false || process.platform !== 'win32') return Promise.resolve(true);
  return new Promise(resolve => {
    execFile('tasklist', ['/fo', 'csv', '/nh'], { windowsHide: true, maxBuffer: 4 * 1024 * 1024 }, (err, out) => {
      if (err) return resolve(true);           // en cas de doute, on continue normalement
      resolve(GAME_PROCESS.test(String(out)));
    });
  });
}

// ---------------------------------------------------------------- boucle principale

function schedule(sec) {
  clearTimeout(loopTimer);
  loopTimer = setTimeout(cycle, Math.max(5, sec) * 1000);
}

async function cycle(force = false) {
  if (busy) return;
  busy = true;
  let next = config.pollNoMatchSec || 45;
  try {
    next = await doCycle(force);
  } catch (e) {
    log('Erreur cycle : ' + (e && e.stack || e));
    setStatus('error', 'error', e.message);
  } finally {
    busy = false;
    schedule(next);
  }
}

async function doCycle(force) {
  const noMatch = config.pollNoMatchSec || 45;
  const inMatch = config.pollMatchSec || 30;

  if (!config.playerId) {
    setStatus('error', 'noProfile');
    return 60;
  }

  if (!(await gameRunning())) {
    if (state.players.length) log('Smite 2 fermé : overlay vidé');
    if (state.status !== 'sleep') resetMatch();
    state.liveUrl = null;
    setStatus('sleep', 'gameClosed');
    // On vide la page cachée (plus aucune requête) ; jamais pendant que l'utilisateur la regarde
    if (!scraperWin.isVisible() && scraperWin.webContents.getURL() !== 'about:blank') scraperWin.loadURL('about:blank').catch(() => {});
    return 10;                                 // on revérifie toutes les 10 s, sans réseau
  }

  let st;
  if (state.status === 'captcha' && scraperWin.isVisible() && !force) {
    // L'utilisateur est peut-être en train de cocher la case : on ne recharge surtout pas la page
    st = await runInPage(parser.pageStatus);
    if (st && st.captcha) return 10;
    if (st && !st.ready) return 5;
  } else {
    await scraperWin.loadURL(profileUrl()).catch(e => log('loadURL : ' + e.message));
    st = await waitFor(parser.pageStatus, s => s.ready || s.captcha, 20000);
  }

  if (!st) {
    setStatus('error', 'noResponse');
    return noMatch;
  }

  if (st.captcha) {
    log('Captcha détecté');
    if (state.status !== 'captcha') {
      notify(T('notifyTitle'), T('notifyBody'));
    }
    setStatus('captcha', 'captcha');
    showTrackerWindow();
    return 15;
  }
  // Captcha passé : on recache la fenêtre si c'est nous qui l'avions ouverte
  if (state.status === 'captcha' && scraperWin.isVisible()) scraperWin.hide();

  if (!st.ready) {
    setStatus('error', 'incomplete');
    return noMatch;
  }

  // Le lien "LIVE" n'est pas dans la page de départ : SmiteSource le demande après coup
  // (≈ 4 s après le chargement). On lui laisse le temps avant de conclure "pas de partie".
  if (!st.live) {
    const w = await waitFor(parser.pageStatus, s => !!s.live, (config.liveWaitSec || 12) * 1000, 500);
    if (w && w.live) st = w;
  }

  if (!st.live) {
    if (state.players.length || state.liveUrl) {
      log('Fin de partie : overlay vidé');
      historyNext = 0; historyPostMatch = true;   // la partie terminée arrive dans l'historique
    }
    state.liveUrl = null;
    resetMatch();
    setStatus('idle', 'noMatch');
    if (config.showHistory !== false && Date.now() >= historyNext) await loadHistory();
    return noMatch;
  }

  state.gameSec = st.gameSec;

  // Déjà complet pour cette partie (rôles compris) et pas de rafraîchissement forcé : rien à relire
  if (state.status === 'complete' && !state.rolesMissing && !force) {
    pushState();
    return noMatch;
  }

  // Ouvre la page du live match (lien "LIVE" du profil)
  const liveUrl = new URL(st.live, 'https://smitesource.com').href;
  if (liveUrl !== state.liveUrl) log('Live match : ' + liveUrl);
  state.liveUrl = liveUrl;
  await scraperWin.loadURL(liveUrl).catch(e => log('loadURL : ' + e.message));
  const ms = await waitFor(parser.pageStatus, s => s.rows >= 10 || s.captcha, 15000);
  if (ms && ms.captcha) {
    setStatus('captcha', 'captcha');
    showTrackerWindow();
    return 15;
  }
  if (!ms || ms.rows < 10) {
    setStatus('waiting', 'matchFound');
    return inMatch;
  }
  if (ms.gameSec != null) state.gameSec = ms.gameSec;
  await sleep(500);
  const res = await runInPage(parser.parseScoreboard);
  const players = (res && res.players) || [];
  const known = players.filter(p => p.god);
  const withSr = players.filter(p => p.sr != null);
  log(`Tableau lu : ${players.length} lignes, ${known.length} dieux, ${withSr.length} rangs`);

  if (known.length === 0) {
    state.players = [];
    setStatus('waiting', 'waitingData');
    return inMatch;
  }

  // La partie est identifiée par les pseudos (un nouveau dieu peut ne pas avoir d'image sur SmiteSource)
  const signature = players.map(p => p.name).sort().join(',');
  if (signature !== state.signature) {
    state.signature = signature;
    cancelAutoHide();
    state.autoHideDone = false;
    if (!state.visible) showOverlay();     // nouvelle partie : l'overlay revient tout seul
    state.incompleteTries = 0;
    state.rolesMissing = false;
    state.match = { ally: null, enemy: null };
    for (const p of players) {
      if (!p.god || p.godGuessed) {
        log(`Dieu ${p.god ? 'deviné (' + p.god + ')' : 'introuvable'} pour ${p.name} — images de la ligne : ${(p.imgInfo || []).join(' ; ')}`);
      }
    }
  }
  try {
    await matchPortraits(players);
  } catch (e) {
    log('Reconnaissance des portraits : erreur ' + (e && e.message || e));
  }
  state.players = assignSlots(players);
  const unknownRoles = state.players.filter(p => p.roleUnknown).length;

  const complete = players.length >= 10 && withSr.length >= 10;
  if (complete) {
    log('Données complètes : ' + state.players.map(p => `${p.side}${p.slot}:${p.god}/${p.role || '?'}/${p.rankSlug}/${p.sr}${p.party ? '/G' + p.group : ''}`).join(' '));
    // Rangs et SR d'abord, la plateforme arrive juste après (une page profil par joueur)
    setStatus('complete');
    await loadPlatforms();
    startAutoHide();
    if (config.showHistory !== false && !state.history) await loadHistory();   // appli lancée en pleine partie
    if (unknownRoles) {
      // SmiteSource affiche "?" comme rôle : on ne peut pas savoir sous quel portrait va chaque joueur.
      // On affiche le nom du dieu sur ces badges et on relit le tableau au cas où les rôles arrivent.
      state.incompleteTries++;
      state.rolesMissing = state.incompleteTries < (config.maxIncompleteTries || 12);
      if (state.incompleteTries === 1) log(`Rôles inconnus pour ${unknownRoles} joueur(s) : nom du dieu affiché`);
      setStatus('complete');
      return state.rolesMissing ? inMatch : noMatch;
    }
    state.rolesMissing = false;
    setStatus('complete');
    return noMatch;
  }
  state.incompleteTries++;
  if (state.incompleteTries >= (config.maxIncompleteTries || 12)) {
    setStatus('complete');      // on arrête d'insister, on garde ce qu'on a
    return noMatch;
  }
  setStatus('partial', 'partial', withSr.length);
  return inMatch;
}

// ---------------------------------------------------------------- reconnaissance des portraits du HUD
// SmiteSource n'a souvent pas les rôles ("?") : on ne sait alors pas sous quel portrait va chaque joueur.
// On capture le haut de l'écran et on compare chaque portrait aux 5 icônes SmiteSource de son équipe.

let matcherWin = null;
const iconCache = new Map();

function createMatcher() {
  matcherWin = new BrowserWindow({
    show: false,
    width: 400,
    height: 300,
    webPreferences: { backgroundThrottling: false }
  });
  matcherWin.loadFile(path.join(__dirname, 'matcher.html'));
}

async function fetchIcon(url) {
  if (iconCache.has(url)) return iconCache.get(url);
  const r = await scraperWin.webContents.session.fetch(url);
  if (!r.ok) throw new Error(`icône ${r.status} : ${url}`);
  const b64 = Buffer.from(await r.arrayBuffer()).toString('base64');
  iconCache.set(url, b64);
  return b64;
}

// Base de portraits : portraits/<dieu>.jpg (icônes du jeu) et portraits/appris/<dieu>.jpg (pris sur le HUD).
// Un seul fichier appris par dieu, écrasé à chaque fois : la taille reste minuscule.
const PORTRAITS_DIR = path.join(__dirname, 'portraits');
const LEARNED_DIR = path.join(PORTRAITS_DIR, 'appris');

function libraryRefs(god) {
  const k = gods.key(god);
  const out = [];
  for (const f of [path.join(PORTRAITS_DIR, k + '.jpg'), path.join(LEARNED_DIR, k + '.jpg')]) {
    try { out.push(fs.readFileSync(f).toString('base64')); } catch (e) { /* pas de portrait */ }
  }
  return out;
}

function learnPortraits(order, crops) {
  try {
    fs.mkdirSync(LEARNED_DIR, { recursive: true });
    const done = [];
    order.forEach((god, i) => {
      if (!god || !crops[i]) return;   // dieu inconnu de SmiteSource : pas de nom pour le fichier
      fs.writeFileSync(path.join(LEARNED_DIR, gods.key(god) + '.jpg'), Buffer.from(crops[i], 'base64'));
      done.push(god);
    });
    if (done.length) log('Portraits appris : ' + done.join(', '));
  } catch (e) {
    log('Portraits : enregistrement impossible (' + e.message + ')');
  }
}

async function captureScreen() {
  const d = screen.getPrimaryDisplay();
  const sf = d.scaleFactor || 1;
  const size = { width: Math.round(d.bounds.width * sf), height: Math.round(d.bounds.height * sf) };
  const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: size });
  const src = sources.find(s => String(s.display_id) === String(d.id)) || sources[0];
  return src && !src.thumbnail.isEmpty() ? src.thumbnail : null;
}

async function matchPortraits(players) {
  if (config.matchPortraits === false) return;
  if (state.calibrate) return;                       // les cadres jaunes recouvrent les portraits
  if (!matcherWin || matcherWin.isDestroyed()) return;
  const teams = splitTeams(players);
  const need = ['ally', 'enemy'].filter(side => {
    const team = teams[side];
    const m = state.match[side];
    // Au moins 4 joueurs avec une image de référence : le 5e se place par élimination
    const withRef = team.filter(p => p.godImg || (p.god && libraryRefs(p.god).length)).length;
    return team.length === 5 && withRef >= 4 && !team.every(hasKnownRole) && !(m && m.ok);
  });
  if (!need.length) return;

  const img = await captureScreen();
  if (!img) { log('Reconnaissance : capture d’écran impossible'); return; }
  const L = config.layout || {};
  const W = img.getSize().width;
  const scale = W / (L.baseWidth || 2560);
  const stripH = Math.max(20, Math.round((L.y || 110) * scale));   // tout ce qui est au-dessus des badges
  const strip = img.crop({ x: 0, y: 0, width: W, height: stripH });
  // Zone lue dans chaque portrait, relative à son centre (évite le niveau en bas à gauche et l'icône de rôle en haut à gauche)
  const box = Object.assign({ dx: -24, dy: 4, w: 62, h: 40 }, L.portraitBox || {});
  // Portrait entier (pour la comparaison de forme)
  const full = Object.assign({ dx: -44, dy: 0, w: 88, h: 52 }, L.portraitFull || {});
  const toPx = (cx, b, side, i) => ({
    side, i,
    x: Math.round((cx + b.dx) * scale),
    y: Math.round(b.dy * scale),
    w: Math.round(b.w * scale),
    h: Math.min(stripH - Math.round(b.dy * scale), Math.round(b.h * scale))
  });
  const boxes = [], pboxes = [];
  for (const side of ['ally', 'enemy']) {
    ((side === 'ally' ? L.allyX : L.enemyX) || []).forEach((cx, i) => {
      boxes.push(toPx(cx, box, side, i));
      pboxes.push(toPx(cx, full, side, i));
    });
  }
  const icons = {};
  for (const side of need) {
    icons[side] = [];
    for (const p of teams[side]) {
      let b64 = null;
      if (p.godImg) {
        try { b64 = await fetchIcon(p.godImg); } catch (e) { log('Icône SmiteSource indisponible : ' + godLabel(p)); }
      }
      const extra = p.god ? libraryRefs(p.god) : [];
      if (!extra.length && !state.match[side]) log('Pas de portrait en base pour ' + godLabel(p) + ' (placé par élimination, sera appris)');
      icons[side].push({ god: p.name, b64, extra });   // identifié par le pseudo
    }
  }
  const job = { strip: strip.toPNG().toString('base64'), boxes, pboxes, icons, wantCrops: true };
  const res = await matcherWin.webContents.executeJavaScript('runMatch(' + JSON.stringify(job) + ')', true);

  if (res && res.debugPng) {
    try { fs.writeFileSync(path.join(__dirname, 'match-debug.png'), Buffer.from(res.debugPng, 'base64')); } catch (e) { /* ignore */ }
  }
  const minMargin = config.matchMinMargin != null ? config.matchMinMargin : 0.012;
  const minScore = config.matchMinScore != null ? config.matchMinScore : 0.6;
  for (const side of need) {
    const r = res && res.sides && res.sides[side];
    if (!r) continue;
    const label = side === 'ally' ? 'alliés' : 'ennemis';
    const byName = new Map(teams[side].map(p => [p.name, p]));
    const names = ids => ids.map(id => godLabel(byName.get(id))).join(', ');
    log(`  matrice ${label} (lignes = portraits 1-5, colonnes = ${names(r.gods)}) : ${JSON.stringify(r.matrix)}`);
    // Un dieu sans aucune image de référence compte 0 partout : on n'en tient pas compte dans le score
    const nRef = r.hasRef.filter(Boolean).length || 1;
    const adj = s => s * r.hasRef.length / nRef;
    if (r.dark.every(Boolean) || adj(r.score) < minScore) {
      // HUD pas visible (écran noir, tableau des scores, fin de partie…) : on ignore cette capture
      log(`Reconnaissance ${label} : capture ignorée (score ${adj(r.score).toFixed(3)}, HUD pas visible ?)`);
      continue;
    }
    // On additionne les captures successives : une capture ratée (sort à l'écran, joueur mort) pèse moins
    const key = r.gods.join('|');
    const prev = state.match[side];
    const acc = prev && prev.key === key ? prev : { key, gods: r.gods, sum: r.gods.map(() => r.gods.map(() => 0)), n: 0 };
    r.matrix.forEach((row, i) => row.forEach((v, j) => { acc.sum[i][j] += v; }));
    acc.n++;
    const best = bestAssignment(acc.sum.map(row => row.map(v => v / acc.n)));
    acc.order = best.perm.map(j => acc.gods[j]);
    acc.margin = best.margin;
    acc.score = adj(best.score);
    acc.ok = best.margin >= minMargin;
    state.match[side] = acc;
    log(`Reconnaissance ${label} (${acc.n} capture${acc.n > 1 ? 's' : ''}) : ${names(acc.order)} — `
      + `score ${acc.score.toFixed(3)}, écart ${acc.margin.toFixed(3)} → ${acc.ok ? 'OK' : 'pas encore sûr'}`);
    // Très sûr : on mémorise ces portraits du HUD (nouveaux dieux, icônes refaites, skins)
    const learnMargin = config.learnMinMargin != null ? config.learnMinMargin : 0.03;
    if (config.learnPortraits !== false && acc.ok && !acc.learned && acc.margin >= learnMargin && r.crops
        && r.order.join('|') === acc.order.join('|')) {
      learnPortraits(acc.order.map(id => (byName.get(id) || {}).god || null), r.crops);
      acc.learned = true;
    }
  }
}

function permutations(a) {
  if (a.length <= 1) return [a];
  const out = [];
  a.forEach((x, i) => permutations([...a.slice(0, i), ...a.slice(i + 1)]).forEach(p => out.push([x, ...p])));
  return out;
}

// matrix[portrait][dieu] -> meilleure affectation, et écart moyen avec la 2e meilleure
function bestAssignment(matrix) {
  const n = matrix.length;
  const scored = permutations([...Array(n).keys()])
    .map(p => ({ p, s: p.reduce((acc, c, slot) => acc + matrix[slot][c], 0) }))
    .sort((x, y) => y.s - x.s);
  const best = scored[0], second = scored[1] || { s: 0 };
  return { perm: best.p, score: best.s / n, margin: (best.s - second.s) / n };
}

// ---------------------------------------------------------------- placement des joueurs

function isMe(p) {
  const n = (config.playerName || '').toLowerCase();
  if (p.platformId && String(p.platformId).toLowerCase() === String(config.playerId).toLowerCase()) return true;
  if (n && (p.name || '').toLowerCase() === n) return true;
  return false;
}

function roleOrder() {
  return config.roleOrder || ['Solo', 'Jungle', 'Mid', 'Support', 'Carry'];
}

// SmiteSource écrit "Mid", l'ancienne config "Middle" : on compare sans en tenir compte
const roleKey = r => { const k = String(r || '').toLowerCase(); return k === 'middle' ? 'mid' : k; };

function hasKnownRole(p) {
  return roleOrder().some(r => roleKey(r) === roleKey(p.role));
}

function godLabel(p) {
  return p ? (p.god || `dieu inconnu (${p.name})`) : '?';
}

function splitTeams(players) {
  const me = players.find(isMe) || players.find(p => !p.hasLink);
  const myTeam = me ? me.team : null;
  return {
    me,
    ally: players.filter(p => p.team && p.team === myTeam),
    enemy: players.filter(p => p.team && p.team !== myTeam)
  };
}

// ---------------------------------------------------------------- plateformes (page profil de chaque joueur)

const platformCache = new Map();   // identifiant SmiteSource -> "Steam", "Epic", "PlayStation", "Xbox"…

function platformKey(name) {
  const n = String(name || '').toLowerCase();
  if (!n) return null;
  if (n.includes('steam')) return 'steam';
  if (n.includes('epic')) return 'epic';
  if (n.includes('playstation') || n === 'psn' || n === 'ps') return 'psn';
  if (n.includes('xbox')) return 'xbl';
  if (n.includes('switch')) return 'switch';
  return null;
}

async function loadPlatforms() {
  if (config.showPlatform === false) return;
  const ids = [...new Set(state.players.map(p => p.platformId).filter(id => id && !platformCache.has(id)))];
  if (ids.length) {
    try {
      await scraperWin.webContents.executeJavaScript('window.__ids = ' + JSON.stringify(ids) + '; true', true);
      const res = await runInPage(parser.fetchPlatforms) || {};
      for (const id of ids) if (res[id]) platformCache.set(id, res[id]);
      log('Plateformes : ' + ids.map(id => (state.players.find(p => p.platformId === id) || {}).name + '=' + (res[id] || '?')).join(', '));
    } catch (e) {
      log('Plateformes : erreur ' + (e && e.message || e));
    }
  }
  state.players = state.players.map(p => ({ ...p, platform: platformKey(platformCache.get(p.platformId)) || p.platform }));
  pushState();
}

// ---------------------------------------------------------------- historique (5 dernières parties)

async function loadHistory() {
  if (!config.playerId) return;
  const forId = config.playerId;
  await scraperWin.loadURL(profileUrl() + '?tab=matches').catch(e => log('loadURL : ' + e.message));
  const h = await waitFor(parser.profileHistory, x => x && x.rows >= 5, 15000);
  if (forId !== config.playerId) return;            // compte changé entre-temps
  if (h && h.games && h.games.length) {
    state.history = { rank: h.rank, rankImg: h.rankImg, games: h.games, at: Date.now() };
    log('Historique : ' + h.games.map(g => (g.win ? 'V' : 'D') + (g.delta != null ? (g.delta > 0 ? '+' : '') + g.delta : '') + ' ' + g.god).join(', '));
    if (historyPostMatch) { historyPostMatch = false; historyNext = Date.now() + 3 * 60 * 1000; }
    else historyNext = Date.now() + 10 * 60 * 1000;
    pushState();
  } else {
    log('Historique : rien lu');
    historyNext = Date.now() + 2 * 60 * 1000;
  }
}

function assignSlots(players) {
  const teams = splitTeams(players);
  const me = teams.me;
  const order = roleOrder();
  const out = [];
  for (const side of ['ally', 'enemy']) {
    const team = teams[side];
    const slots = [null, null, null, null, null];
    const rest = [];
    const m = state.match[side];
    const rolesComplete = team.length === 5 && team.every(hasKnownRole);
    if (!rolesComplete && m && m.order && team.length === 5 && m.order.every(id => team.some(p => p.name === id))) {
      // Ordre reconnu sur l'écran du jeu (portraits du HUD comparés aux icônes SmiteSource).
      // Pas encore sûr : on place quand même au mieux, mais le nom du dieu reste affiché.
      m.order.forEach((id, i) => { slots[i] = team.find(p => p.name === id); });
      if (!m.ok) slots.forEach(p => rest.push(p));
    } else {
      for (const p of team) {
        const i = order.findIndex(r => roleKey(r) === roleKey(p.role));
        if (i >= 0 && !slots[i]) slots[i] = p; else rest.push(p);
      }
    }
    // Rôle inconnu ("?" sur SmiteSource) ou en double : position devinée, on le signale
    const guessed = new Set(rest);
    for (const p of rest) {
      const i = slots.findIndex(s => !s);
      if (i >= 0) slots[i] = p;
    }
    slots.forEach((p, i) => {
      if (!p) return;
      if (me && p === me && !p.platform) p.platform = config.platform;
      out.push({ ...p, side, slot: i, isMe: p === me, roleUnknown: guessed.has(p),
        platform: platformKey(platformCache.get(p.platformId)) || p.platform });
    });
  }
  // Groupes : même numéro = même groupe. Alliés d'abord (G1, G2…), puis ennemis à la suite.
  const groups = new Map();
  for (const p of out) {
    if (p.party == null) continue;
    const k = p.side + ':' + p.team + ':' + p.party;
    if (!groups.has(k)) groups.set(k, groups.size + 1);
    p.group = groups.get(k);
  }
  return out;
}

// ---------------------------------------------------------------- tray, raccourcis, notifications

function notify(title, body) {
  try { if (Notification.isSupported()) new Notification({ title, body, silent: true }).show(); } catch (e) { /* ignore */ }
}

function statusLabel() {
  switch (state.status) {
    case 'complete': return T('complete');
    case 'partial': return state.message;
    case 'waiting': return state.message;
    case 'captcha': return T('captchaShort');
    case 'error': return state.message;
    case 'sleep': return T('gameClosed');
    default: return T('noMatch');
  }
}

function updateTray() {
  if (!tray) return;
  const kl = a => hotkeyOf(a) ? ' (' + keyLabel(hotkeyOf(a)) + ')' : '';
  tray.setToolTip('Smite Track — ' + statusLabel());
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: T('trayStatus') + statusLabel(), enabled: false },
    { label: T('trayTracking') + (activeName() || T('trayNone')), enabled: false },
    { type: 'separator' },
    { label: T('traySettings'), click: showSetup },
    { label: `${T(state.visible ? 'trayHide' : 'trayShow')}${kl('toggle')}`, click: toggleOverlay },
    { label: T('trayBadges') + kl('toggleBadges'), type: 'checkbox', checked: state.visible && !state.hideBadges, click: toggleBadges },
    { label: T('trayHistory') + kl('toggleHistory'), type: 'checkbox', checked: state.visible && !state.hideHistory, click: toggleHistory },
    { label: T(state.edit ? 'trayEditQuit' : 'trayEdit') + kl('edit'), click: toggleEdit },
    { label: T('trayRefresh'), click: () => cycle(true) },
    { label: T('trayOpen'), click: showTrackerWindow },
    { label: T(state.calibrate ? 'trayCalibQuit' : 'trayCalib'), click: toggleCalibrate },
    { label: T('trayReload'), click: reloadConfig },
    { type: 'separator' },
    { label: T('trayQuit'), click: () => { app.isQuitting = true; app.quit(); } }
  ]));
}

function activeName() {
  const p = (config.profiles || []).find(x => x.id === config.playerId);
  return (p && p.name) || config.playerName || config.playerId || '';
}

let hideTimer = null;

function showOverlay(keepParts) {
  clearTimeout(hideTimer);
  if (!keepParts) { state.hideBadges = false; state.hideHistory = false; }
  state.hiding = false;
  state.visible = true;
  overlayWin.showInactive();
  pushState();
}

// Masque avec une petite animation de sortie (si les animations sont activées)
function hideOverlay() {
  cancelAutoHide();
  if (!state.visible || state.hiding) return;
  const done = () => {
    state.hiding = false;
    state.visible = false;
    overlayWin.hide();
    pushState();
  };
  if (config.animations === false) return done();
  state.hiding = true;
  pushState();
  hideTimer = setTimeout(done, 420);
}

function toggleOverlay() {
  if (state.edit) return;
  if (state.visible && !state.hiding) hideOverlay(); else showOverlay();
}

// Raccourcis "badges seuls" / "historique seul" : n'affiche ou ne masque qu'une partie
function togglePart(part) {
  if (state.edit) return;
  const other = part === 'hideBadges' ? 'hideHistory' : 'hideBadges';
  if (!state.visible || state.hiding) {
    state[part] = false; state[other] = true;
    showOverlay(true);
    return;
  }
  state[part] = !state[part];
  if (state[part] && state[other]) { hideOverlay(); return; }
  pushState();
}
const toggleBadges = () => togglePart('hideBadges');
const toggleHistory = () => togglePart('hideHistory');

// Mode édition : l'overlay devient cliquable, on déplace / redimensionne les blocs à la souris
function toggleEdit() {
  if (!overlayWin || overlayWin.isDestroyed()) return;
  state.edit = !state.edit;
  cancelAutoHide();
  if (state.edit) {
    if (state.calibrate) state.calibrate = false;
    if (!state.visible || state.hiding) showOverlay(true);
    overlayWin.setIgnoreMouseEvents(false);
    overlayWin.setFocusable(true);
    overlayWin.focus();
    log('Mode édition');
  } else {
    overlayWin.setIgnoreMouseEvents(true, { forward: false });
    overlayWin.setFocusable(false);
    overlayWin.blur();
    log('Fin du mode édition');
  }
  pushState();
}

// Masquage automatique X secondes après que toutes les infos sont affichées (une fois par partie)
let autoHideTimer = null;

function startAutoHide() {
  const sec = config.autoHideSec || 0;
  if (!sec || state.calibrate || state.edit || state.autoHideDone || !state.visible) return;
  state.autoHideDone = true;
  state.autoHide = { until: Date.now() + sec * 1000, total: sec * 1000 };
  clearTimeout(autoHideTimer);
  autoHideTimer = setTimeout(() => { state.autoHide = null; hideOverlay(); }, sec * 1000);
  log(`Masquage automatique dans ${sec} s`);
  pushState();
}

function cancelAutoHide() {
  clearTimeout(autoHideTimer);
  if (state.autoHide) { state.autoHide = null; pushState(); }
}

function toggleCalibrate() {
  config = loadConfig();
  state.calibrate = !state.calibrate;
  cancelAutoHide();
  if (state.calibrate && !state.visible) showOverlay();
  pushState();
}

function reloadConfig() {
  config = loadConfig();
  registerHotkeys();
  pushState();
}

function keyLabel(k) {
  return String(k).replace(/Control/g, 'Ctrl');
}

function registerHotkeys() {
  globalShortcut.unregisterAll();
  const hk = config.hotkeys || {};
  const reg = (key, fn) => {
    if (!key) return;
    try {
      if (!globalShortcut.register(key, fn)) log('Raccourci déjà pris : ' + key);
    } catch (e) { log('Raccourci invalide : ' + key); }
  };
  // Un seul raccourci par défaut : afficher / masquer l'overlay. Le reste est dans le menu de l'icône.
  reg(hotkeyOf('toggle'), toggleOverlay);
  reg(hotkeyOf('toggleBadges'), toggleBadges);
  reg(hotkeyOf('toggleHistory'), toggleHistory);
  reg(hotkeyOf('edit'), toggleEdit);
  reg(hk.refresh, () => cycle(true));
  reg(hk.tracker, showTrackerWindow);
  reg(hk.calibrate, toggleCalibrate);
  reg(hk.setup, showSetup);
}

// ---------------------------------------------------------------- démarrage

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.whenReady().then(() => {
    if (process.platform === 'win32') app.setAppUserModelId('Smite Track');
    // Premier lancement : langue de Windows (français / español), sinon anglais
    if (!config.lang) { const l = String(app.getLocale() || '').slice(0, 2).toLowerCase(); config.lang = ['fr', 'es'].includes(l) ? l : 'en'; saveConfig(); }
    createOverlay();
    createScraper();
    createMatcher();
    tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'icon.png')));
    tray.on('click', showSetup);                       // clic gauche : la fenêtre profil
    tray.on('right-click', () => tray.popUpContextMenu());
    registerHotkeys();
    setupIpc();
    ipcMain.on('overlay-ready', pushState);
    screen.on('display-metrics-changed', () => {
      const d = screen.getPrimaryDisplay();
      overlayWin.setBounds(d.bounds);
      pushState();
    });
    log('Démarrage — profil : ' + profileUrl());
    updateTray();
    if (!config.playerId) showSetup();
    cycle(true);
  });

  app.on('second-instance', showSetup);   // relancer l'appli = rouvrir la fenêtre profil
  app.on('will-quit', () => globalShortcut.unregisterAll());
  app.on('window-all-closed', () => { /* on reste actif dans la zone de notification */ });
}
