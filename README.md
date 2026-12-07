# Smite Track

Overlay pour **Smite 2** : affiche sous chaque portrait du HUD le **rang**, le **SR**, la **plateforme** et les **groupes** des 10 joueurs de ta partie, plus une **estimation du SR** gagné / perdu et l'**historique de tes 5 dernières parties**.

Les données viennent du « live match » de [SmiteSource](https://smitesource.com), lu par l'appli comme tu le ferais dans ton navigateur. L'appli ne touche pas au jeu (aucune lecture de la mémoire de Smite 2) : c'est juste une fenêtre transparente par-dessus.

> Projet perso de fan, **sans aucun lien avec Hi-Rez Studios ni avec SmiteSource**. Smite et les visuels des dieux appartiennent à Hi-Rez Studios.

## Installation (Windows)

1. Télécharge le zip de la dernière version dans **[Releases](../../releases)** (ou *Code > Download ZIP*).
2. Installe [Node.js](https://nodejs.org) (version LTS).
3. Dézippe le dossier où tu veux, puis double-clic sur **`INSTALLER.bat`** (télécharge Electron, ~110 Mo).
4. Lance **Smite Track** depuis le menu Démarrer, colle le lien de ton profil SmiteSource, et lance Smite 2 en **plein écran fenêtré**.

## Raccourcis

| Touches | Action |
|---|---|
| `Ctrl+Shift+F10` | Tout afficher / masquer |
| `Ctrl+Shift+F8` | Badges seuls |
| `Ctrl+Shift+F9` | Historique seul |
| `Ctrl+Shift+F11` | Mode édition : déplacer / redimensionner les blocs à la souris |

Tous modifiables dans **Réglages > Raccourci**.

## Fonctionnalités

- Badges en verre sous les portraits : rang, SR, plateforme, couleur par groupe (G1, G2…)
- Estimation du SR gagné / perdu selon ton SR et l'écart de SR entre les deux équipes
- Historique des 5 dernières parties (bandeau, carré ou colonne)
- Masquage automatique, animations, opacité, taille, couleurs
- Plusieurs comptes, français / English / español
- Veille : ne contacte pas SmiteSource tant que Smite 2 n'est pas lancé

Plus de détails dans [LISEZ-MOI.txt](LISEZ-MOI.txt).

## Mise à jour

Télécharge la nouvelle version et remplace les fichiers **en gardant ton `config.json`** (tes réglages et tes comptes).
