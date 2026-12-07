SMITE TRACK
===========

Shows in game, under each HUD portrait in Smite 2, the rank (Deity, Demigod...) and SR
of every player in your match. The data comes from the SmiteSource "live match" page,
read in real time by the app: you never need to open SmiteSource yourself.

Fan project, not affiliated with Hi-Rez Studios or SmiteSource.


INSTALL (once)
--------------
1. Install Node.js (LTS version): https://nodejs.org
2. Unzip this folder wherever you like (e.g. Documents\Smite-Track). Don't move it afterwards
   (or run INSTALLER.bat again to recreate the shortcut).
3. Double-click INSTALLER.bat (downloads Electron, ~110 MB, 1-2 min).
   It creates the "Smite Track" shortcut in the Start menu.


HOW TO USE
----------
1. Start "Smite Track" (Start menu, or double-click Smite-Track.bat).
   An icon appears next to the clock.
2. Run Smite 2 in "Windowed Fullscreen" (borderless). In exclusive fullscreen,
   nothing can be drawn on top of the game.
3. In a match, the badges appear as soon as SmiteSource shows your live match.

On first launch the settings window opens (later: click the tray icon). Paste the link
to your SmiteSource page (https://smitesource.com/player/...) and click "Track".
You can add your smurfs and switch between them in one click.

If a SmiteSource window opens with the Cloudflare "Verify you are human" box:
tick it, the window hides itself again. It only happens once in a while.


HOTKEYS, SETTINGS AND MENU
--------------------------
  Ctrl+Shift+F10      show / hide everything (the overlay comes back by itself next match)
  Ctrl+Shift+F8       badges only (show / hide just the ranks under the portraits)
  Ctrl+Shift+F9       history only (show / hide just the last 5 games)
  Ctrl+Shift+F11      edit mode: the overlay becomes clickable. Drag the blocks (Allies, Enemies,
                      History) to move them, pull the white corner to resize them.
                      The history can be a strip, a square or a column.
                      Esc, Enter or "Done" to leave. Everything is saved right away.
                      "Reset" puts everything back where it was.
                      Every hotkey can be changed (or turned off) in Settings > Hotkey.
  Click the icon      Settings window:
                        Accounts   change the followed profile, switch accounts
                        Overlay    auto-hide after X seconds, animations, opacity,
                                   size, color, parties, platform, calibration mode
                        Hotkey     pick your own key combinations (one per action)
                        Language   English, francais, espanol
                      Square button at the top right (or F11): maximize / fullscreen.
  Sleep               while Smite 2 isn't running, the app doesn't contact SmiteSource
                      (can be turned off in Settings > Overlay).
  Right-click         menu: refresh, open SmiteSource (captcha), edit mode, Quit

Data shows up around 5 min into the match: SmiteSource waits for Hi-Rez's first update.
Ranks and SR first, then platforms a few seconds later.
SR estimate: under your SR, +57 / -56 = what you win if you win / lose if you lose (within ~6),
based on your SR and the average SR gap between the two teams (630 results analyzed).
Can be shown for every player in Settings > Overlay.
History: bottom right, your rank, your last 5 games (god, SR won / lost),
win rate and net SR. Can be turned off in Settings > Overlay. Position and size: edit mode.
Parties: each party has its own color (bar on the left of the badge) + G1, G2... (same color = same party).


ADVANCED SETTINGS (config.json, open it with Notepad)
-----------------------------------------------------
  allyX / enemyX   horizontal center of each HUD portrait (in pixels, for a 2560-wide screen;
                   the app adapts to other resolutions automatically)
  y                height where the badges start
  badgeScale       badge size (1.0 = normal, 0.8 = smaller...)
  showGodName      true to show the god's name under each badge
  pollMatchSec     how often to check during a match (seconds)
  pollNoMatchSec   how often to check outside a match (seconds)
After a change: right-click the icon > "Reload config.json".

Placement: SmiteSource gives each player's role, so the badges follow the HUD order
(Solo, Jungle, Mid, Support, Carry). If a role is missing, the app recognizes the
portraits on screen (portraits\ folder).


TROUBLESHOOTING
---------------
- debug-log.txt (in this folder) records everything the app does. Attach it if you report a bug:
  https://github.com/Virgules/Smite-Track/issues
- If nothing shows up: right-click the icon > Open SmiteSource, to see the page and check it loads.
- If SmiteSource changes its website, reading can break until the app is updated.

Note: the app reads your SmiteSource page the way you would. It never touches the game
(no reading of Smite 2's memory), it's just a transparent window on top of it.


UPDATING
--------
Download the latest release: https://github.com/Virgules/Smite-Track/releases/latest
Replace the files but keep your config.json (your settings and accounts).
