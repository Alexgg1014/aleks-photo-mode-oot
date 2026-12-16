# Alek's Photo Mode for Longshot (Ocarina of Time) — beta 0.5.1

A photo mode with a free / orbit camera and a tabbed options menu: 22 filters (including a new comic-book look),
colour grading, lens effects, depth of field with aperture, PNG frames and logos, composition grids, ambience
presets, hide Link / NPCs / enemies, camera collision, and PNG screenshots. Spanish and English UI: the menu follows
the game's language, or pick one in the menu (the full guide, in Spanish, is `LEEME.md`).

**Needs a Longshot nightly** (1301 or newer).

## Install

Copy the `photo-mode` folder into your profile's `mods` folder (or Launcher → Mods → Add mods), start the game and
accept the permissions in F1 → Mods.

## Controls

| | DualSense | Xbox | Switch | Keyboard |
|---|---|---|---|---|
| Open / close | D-pad Down + R3 | D-pad Down + RS | D-pad Down + RS | F6 |
| Take photo | Circle | B | A | P |
| Options menu | Square | X | Y | O |
| Exit | Cross | A | B | B |
| Hide the interface | Triangle | Y | X | H |
| Compare before / after (hold) | set it in Settings | set it in Settings | set it in Settings | C |
| Move / look | Sticks | Sticks | Sticks | WASD, arrows, mouse |
| Up / down | R2 / L2 | RT / LT | ZR / ZL | F / Z |
| Zoom / roll | D-pad | D-pad | D-pad | 2, 4 / 1, 3 |

Every button can be rebound in the menu → Settings tab: each action has a keyboard row and a controller row (a single
button; Reset puts the default back, combos included). F1 → Mods only rebinds keys (the game's own list has no controller buttons): use the menu's Settings tab for those. With the menu open, the right stick and R2 / L2 still
move the camera, and Triangle (or the menu's "Hide interface" button) tucks the menu away so you can see the whole shot;
Triangle again brings it back.

## What's new in 0.5.5

- **Possible fix for Link's motion breaking after toggling him.** Leaving the mode (or hiding Link) could leave his
  animation speed at 0 or a frozen character if the game was still paused. They are now given back in play, and retried
  for a few seconds after you leave. If it still happens, please send the "photo mode:" lines of longshot_log.txt.
- **New setting "Edit the scene with the world held lightly"** (Scene → World → Time, on by default). With the Scene tab
  open nearby characters are frozen and Link's idle is stopped, but the world is not paused (weather and water can still
  move a little). Turn it off to keep the world fully paused, at the cost of unpausing it for a few frames on each change.

## What's new in 0.5.4

- **Camera controls can be rebound** (Settings → Camera controls): up, down, faster, slower, zoom in / out and roll left /
  right, each with its own controller button and a Reset. The keyboard keeps WASD, F / Z, 2 / 4 and 1 / 3.

## What's new in 0.5.3

- **Scene tab split in three** (World / Link / Pose), so it is no longer one long list.
- **Controller rows have "Reset"** (puts the mod's own button back) instead of "Delete".
- **Changing Link's pose, face or parts no longer jumps the scene.** While the Scene tab is open the world is held by
  freezing the nearby actors (water, sky and particles keep moving a little); every change is written at once, with no
  more unpausing. Closing the menu or leaving the tab brings the full pause back.
- **The fake lights are gone** (they looked bad). They come back when the API can place real lights.

## What's new in 0.5.1

- **Preset poses for Link** (Scene tab): a list (look left / right / up / down, head tilted, proud, shy, curious) and a
  button to go back to the game's own. The per-bone sliders are still there under "Advanced pose".
- **Rebinding buttons rewritten.** Press a row's button in Settings → Controls and the menu hides while it waits for
  you (10 s): press the button or the combo, let go, and it is saved and the menu comes back. No action of the mode
  reacts meanwhile, so any button works, including the menu button and the open / close combo.

## What's new in 0.5.0

- **Link's body** (Scene tab): hide parts of his model (cap, shield...) and turn his bones on top of his animation
  (head, hands...). Experimental (Preview in the mod API).
- **The scene no longer creeps forward when you change something.** Changing Link's face, pose or parts, or hiding
  characters, used to let the world run about 12 frames. Now the pause is released for only a few frames while the nearby
  characters and Link are held still; only the sky, water and particles can move a little.
- **Open / close with the menu button:** Square (DualSense), X (Xbox) or Y (Switch) opens the menu and closes it again.
- **Rebinding controller buttons works** in Settings → Controls (pick the row, press the button, let go).
- **Reset all settings** button in Settings.

## What's new in 0.4.1

- **My looks:** five slots (Basic tab) to save, load and delete your whole style: filter, colour, lens, focus,
  ambience, framing, frame and logo. They are kept for every save.
- **Compare before / after:** hold C (or a controller button you pick in Settings) to see the shot with no effects;
  let go and they come back. The photo itself always keeps them.
- **Opening the mode is now D-pad Down + R3** (D-pad Down + RS on Xbox and Switch). Recent nightlies use L3 + R3 for their Progress window.

## What's new in 0.4.0

- **New menu layout** (6 tabs, no title bar) and a slim button bar at the bottom of the screen.
- **Fixed:** after hiding the interface from the menu, Triangle brings it back and the camera keeps working.
- **Photo mode button** in the pause menu (System page).
- Removed the L2 + R2 depth-of-field combo (use the menu, or V).

## What's new in 0.3.9

- **Controller rebinding:** you can now change the controller buttons, and the change applies right away.
- **English:** switching the language redraws the whole menu, and the settings in F1 → Mods are now in English.

## What's new in 0.3.8

- **Comic filter** (replaces "Caricatura"): ink outlines, flat colours and halftone dots in the shadows.
- **Frames fit any screen:** a PNG frame can ship `Name@16x10.png` / `Name@21x9.png` versions next to `Name.png`;
  the mod measures your screen and uses the closest one. Only `Name` shows in the menu.
- **Camera collision with the world frozen:** with collision on, "Freeze the world" stops nearby characters
  instead of pausing the game, because collision needs physics running (the sky and water keep moving).
- **Hide the menu** with Triangle to check the framing, and the on-screen help is now a one-per-line list that fits
  on screen.

## Where are the photos?

In your Longshot data folder, `profiles\default\user\screenshots\aleks\photo-mode\`. The help, the menu and the
grids are never in the photo. Mods can't save anywhere else, but you can make the folder show up in Pictures with a
junction (change the target to your own path):

```powershell
New-Item -ItemType Junction -Path "$([Environment]::GetFolderPath('MyPictures'))\Longshot Photo Mode" -Target "D:\path\to\Longshot\profiles\default\user\screenshots\aleks\photo-mode"
```

## Known limits

- **Depth of field:** the real DoF needs the scene's depth before the upscaler. With some DLSS / render-scale setups
  Longshot doesn't reach that point, so the mod falls back to a "portrait" blur around Link or the centre.
- **Your own PNG frames / logos:** drop them in `frames/` or `logos/` and restart the game (they are loaded at start).
- Hiding actors, freezing them for collision, and Link's face are experimental (the API marks them Preview).

## License

GPL-3.0-or-later (see `LICENSE`). Based on Longshot's official `docs/modding/examples/photo-mode` example. Frames,
logo and button glyphs in this release are original to this mod.

## Credits

Made by Alek. The code and shaders were written with the help of Claude (AI); the design, the in-game testing and the
tuning are mine.
