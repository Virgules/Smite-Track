// Noms des dieux : le jeu (en français) et tracker.gg (en anglais) ne les écrivent pas pareil.
// key() donne une clé commune, utilisée pour les fichiers du dossier portraits/.

function norm(s) {
  return String(s || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/^the\s+/, '')
    .replace(/[^a-z0-9]/g, '');
}

// nom français (normalisé) -> nom anglais (normalisé), seulement quand ils diffèrent
const FR_TO_EN = {
  achille: 'achilles',
  anhour: 'anhur',
  apollon: 'apollo',
  bellone: 'bellona',
  cerbere: 'cerberus',
  cupidon: 'cupid',
  feemorgane: 'morganlefay',
  hercule: 'hercules',
  mercure: 'mercury',
  meduse: 'medusa',
  vulcain: 'vulcan',
  mamanbrigitte: 'mamanbrigitte'
};

// variantes possibles côté tracker.gg -> clé utilisée
const ALIASES = {
  isis: 'eset',
  morgan: 'morganlefay',
  morganlefey: 'morganlefay',
  morrigan: 'morrigan'
};

function key(name) {
  const n = norm(name);
  return ALIASES[n] || FR_TO_EN[n] || n;
}

module.exports = { key, norm };
