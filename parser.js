// Fonctions exécutées DANS la page SmiteSource (navigateur caché).
// Elles sont converties en texte puis injectées : elles ne doivent dépendre de rien d'extérieur.

// État de la page (profil ou match) : captcha ? page prête ? partie en cours ?
function pageStatus() {
  const txt = (document.body && document.body.innerText) || '';
  const title = document.title || '';
  const captcha = /Just a moment|Un instant|Verify you are human|V[ée]rifi(ez|cation)|Human Check|security verification/i.test(title + ' ' + txt.slice(0, 600))
    && !/SmiteSource Profile|PLAYER \/ GOD/i.test(txt);
  const isMatch = /\/match\//.test(location.pathname);
  const ready = isMatch ? /PLAYER \/ GOD|K\/D\/A/i.test(txt) : /SmiteSource Profile|Report Card|\bSR\b/i.test(txt);
  // Lien "LIVE" du profil vers la partie en cours
  const liveLink = [...document.querySelectorAll('a[href*="/match/"]')]
    .find(a => /^LIVE$/i.test((a.innerText || '').trim()));
  const live = liveLink ? liveLink.getAttribute('href') : null;
  // Chrono de la page de match ("LIVE 13 : 10")
  const m = txt.match(/LIVE\s+(\d{1,2})\s*:\s*(\d{2})/);
  const gameSec = m ? (+m[1]) * 60 + (+m[2]) : null;
  const rows = [...document.querySelectorAll('article > div')]
    .filter(r => r.children.length >= 8 && /KDA/.test(r.innerText || '')).length;
  const matchLive = isMatch && /\bLIVE\b/.test(txt.slice(0, 2000));
  return { captcha, ready, isMatch, live, matchLive, gameSec, rows };
}

// Lit les 10 joueurs de la page de match (tableau "Players").
function parseScoreboard() {
  const dec = s => { try { return decodeURIComponent(s || ''); } catch (e) { return s || ''; } };
  const rows = [...document.querySelectorAll('article > div')]
    .filter(r => r.children.length >= 8 && /KDA/.test(r.innerText || ''));
  const teamOf = r => {
    let el = r.parentElement;
    while (el && el !== document.body) {
      const head = (el.innerText || '').slice(0, 40);
      const m = head.match(/^\s*(ORDER|CHAOS)\s*TEAM/i);
      if (m) return m[1][0].toUpperCase() + m[1].slice(1).toLowerCase();
      el = el.parentElement;
    }
    return null;
  };
  const players = rows.map(r => {
    const a = r.querySelector('a[href*="/player/"]');
    const imgs = [...r.querySelectorAll('img')];
    const src = i => dec(i.currentSrc || i.src);
    const role = imgs.find(i => /\/Roles\//i.test(src(i)));
    const god = imgs.find(i => /\/Gods\//i.test(src(i)));
    const rank = imgs.find(i => /SeasonRank/i.test(src(i)));
    // SR : nombre seul dans la cellule du rang
    let sr = null;
    const rankCell = rank ? rank.closest('div') : null;
    const cells = [rankCell, ...r.children].filter(Boolean);
    for (const c of cells) {
      const t = (c.innerText || '').replace(/[\s ,.]/g, '');
      if (/^\d{3,5}$/.test(t)) { sr = parseInt(t, 10); break; }
    }
    const tier = rank ? ((src(rank).match(/SeasonRank_([A-Za-z0-9]+)/) || [])[1] || null) : null;
    // Nom : texte du lien joueur, sinon 2e ligne de la cellule joueur (comptes privés)
    let name = a ? (a.innerText || '').split('\n')[0].trim() : '';
    if (!name) {
      const cell = god ? god.closest('div') : null;
      const lines = ((cell && cell.parentElement && cell.parentElement.innerText) || '').split('\n').map(s => s.trim()).filter(s => s && !/^\d+$/.test(s));
      name = lines[0] || '?';
    }
    const id = a ? ((a.getAttribute('href') || '').match(/\/player\/([^/?#]+)/) || [])[1] || null : null;
    // Groupe : barre de couleur à gauche de la ligne, title="Party 1 (2-stack)"
    const holder = r.parentElement || r;
    const bar = holder.querySelector(':scope > [title^="Party"]') || r.querySelector('[title^="Party"]');
    const pm = bar ? (bar.getAttribute('title') || '').match(/Party\s*(\d+)/i) : null;
    return {
      name,
      hasLink: !!a,
      platform: null,
      platformId: id,
      god: god ? (god.alt || '').trim() || null : null,
      godImg: god ? (god.currentSrc || god.src) : null,
      godGuessed: false,
      imgInfo: null,
      role: role ? (role.alt || '').trim() : null,
      rankSlug: tier ? tier.toLowerCase() : null,
      rankImg: rank ? (rank.currentSrc || rank.src) : null,
      sr,
      party: pm ? +pm[1] : null,
      partyColor: bar ? getComputedStyle(bar).backgroundColor : null,
      team: teamOf(r)
    };
  });
  return { players };
}

// Plateforme de chaque joueur : écrite dans sa page profil ("Current platform: Steam").
// Exécuté dans la page SmiteSource (même site, mêmes cookies). window.__ids = liste des identifiants.
async function fetchPlatforms() {
  const out = {};
  for (const id of (window.__ids || [])) {
    try {
      const html = await (await fetch('/player/' + encodeURIComponent(id))).text();
      const m = html.match(/Current platform:\s*([A-Za-z ]+?)["<]/);
      out[id] = m ? m[1].trim() : null;
    } catch (e) { out[id] = null; }
    await new Promise(r => setTimeout(r, 300));
  }
  return out;
}


// Historique du profil (onglet "Matches") : rang actuel + dernières parties classées.
function profileHistory() {
  const dec = s => { try { return decodeURIComponent(s || ''); } catch (e) { return s || ''; } };
  const txt = (document.body && document.body.innerText) || '';
  const rows = [...document.querySelectorAll('div.group')].filter(g => g.querySelector('button[aria-label$="match details"]'));
  const games = rows.slice(0, 5).map(r => {
    const t = (r.innerText || '').split('\n').map(x => x.trim()).filter(Boolean);
    const label = (r.querySelector('button[aria-label$="match details"]').getAttribute('aria-label') || '');
    const god = label.replace(/^Open\s+/i, '').replace(/\s+match details$/i, '');
    const gi = [...r.querySelectorAll('img')].find(i => /\/Gods\//.test(dec(i.currentSrc || i.src)));
    const res = t.findIndex(x => /^(WIN|LOSS)$/i.test(x));
    const win = res >= 0 ? /^WIN$/i.test(t[res]) : /green/.test((r.querySelector('span.absolute') || {}).className || '');
    let delta = null;
    if (res >= 0 && t[res + 1] && /^[+\-−]?\d+$/.test(t[res + 1])) delta = parseInt(t[res + 1].replace('−', '-'), 10);
    const srAfter = res > 0 && /^[\d,.\s]+$/.test(t[res - 1]) ? parseInt(t[res - 1].replace(/[^\d]/g, ''), 10) : null;
    const kda = t.find(x => /^\d+\/\d+\/\d+$/.test(x)) || null;
    return { god, godImg: gi ? (gi.currentSrc || gi.src).replace(/width=\d+/, 'width=96') : null, win, delta, srAfter, kda };
  });
  const m = txt.match(/\b(BRONZE|SILVER|GOLD|PLATINUM|DIAMOND|OBSIDIAN|MASTER|GRANDMASTER|DEMIGOD|DEITY)(?:\s+(\d))?\s*\n+\s*([\d,.]+)\s*SR/i);
  const ri = [...document.querySelectorAll('img')].find(i => /SeasonRank/i.test(dec(i.currentSrc || i.src)));
  return {
    rows: rows.length,
    rank: m ? { tier: m[1].toLowerCase(), div: m[2] ? +m[2] : null, sr: parseInt(m[3].replace(/[^\d]/g, ''), 10) } : null,
    rankImg: ri ? (ri.currentSrc || ri.src) : null,
    games
  };
}

module.exports = { pageStatus, parseScoreboard, fetchPlatforms, profileHistory };
