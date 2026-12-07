# Smite Track

Overlay for **Smite 2**: shows the **rank**, **SR**, **platform** and **party** of all 10 players under the HUD portraits, plus an **estimated SR gain / loss** and your **last 5 games**.

Data comes from the [SmiteSource](https://smitesource.com) live match page, read by the app the same way you would in your browser. The app never touches the game (no memory reading): it's just a transparent window on top of it.

> Fan project, **not affiliated with Hi-Rez Studios or SmiteSource**. Smite and the god artwork belong to Hi-Rez Studios.

## Install (Windows)

1. Download the zip from the latest **[Release](../../releases)**.
2. Install [Node.js](https://nodejs.org) (LTS).
3. Unzip the folder anywhere, then double-click **`INSTALLER.bat`** (downloads Electron, ~110 MB).
4. Start **Smite Track** from the Start menu, paste the link to your SmiteSource profile, and run Smite 2 in **borderless windowed** mode.

## Hotkeys

| Keys | Action |
|---|---|
| `Ctrl+Shift+F10` | Show / hide everything |
| `Ctrl+Shift+F8` | Badges only |
| `Ctrl+Shift+F9` | History only |
| `Ctrl+Shift+F11` | Edit mode: move / resize blocks with the mouse |

All of them can be changed in **Settings > Hotkey**.

## Features

- Glass badges under the portraits: rank, SR, platform, one color per party (G1, G2…)
- Estimated SR gain / loss, based on your SR and the SR gap between the two teams
- Last 5 games history (strip, square or column layout)
- Auto-hide, animations, opacity, size, colors
- Multiple accounts, English / français / español
- Sleep mode: no requests to SmiteSource while Smite 2 isn't running

More details in [README.txt](README.txt) (also included in the zip).

## Updating

Download the new release and replace the files, **keeping your `config.json`** (your settings and accounts).
