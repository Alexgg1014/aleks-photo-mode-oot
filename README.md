# Alek's Photo Mode for Longshot (Ocarina of Time)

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

## What's new in 1.0.0

- **Fixed: Link could not move after using the Scene tab, until a save was reloaded.** The mod stopped Link's animation
  completely while it wrote a change. Longshot nightlies up to 1840 can lose the call that gives the speed back when the
  game pauses right after it, and the game does not correct a speed that low by itself. Link is now slowed, never stopped.
- **Fixed: the world kept moving with the Scene tab open.** It stays paused now, and runs only for a few frames when you
  change something about Link or the characters.
- That live editing is still there as an option, off by default: Scene → World → "Live preview in the Scene tab".
- Characters, hidden parts and poses are given back more reliably when you leave.

Older versions are in [CHANGELOG.md](CHANGELOG.md).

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
