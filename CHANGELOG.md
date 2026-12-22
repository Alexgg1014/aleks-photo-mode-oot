# Changelog

## 1.0.0

- **Fixed: Link could not move after using the Scene tab, until a save was reloaded.** The mod stopped Link's animation
  completely while it wrote a change. Longshot nightlies up to 1840 can lose the call that gives the speed back when the
  game pauses right after it, and the game does not correct a speed that low by itself. Link is now slowed, never stopped.
- **Fixed: the world kept moving with the Scene tab open.** It stays paused now, and runs only for a few frames when you
  change something about Link or the characters.
- That live editing is still there as an option, off by default: Scene → World → "Live preview in the Scene tab".
- Characters, hidden parts and poses are given back more reliably when you leave.

## 0.5.5

- **Possible fix for Link's motion breaking after toggling him.** Leaving the mode (or hiding Link) could leave his
  animation speed at 0 or a frozen character if the game was still paused. They are now given back in play, and retried
  for a few seconds after you leave. If it still happens, please send the "photo mode:" lines of longshot_log.txt.
- **New setting "Edit the scene with the world held lightly"** (Scene → World → Time, on by default). With the Scene tab
  open nearby characters are frozen and Link's idle is stopped, but the world is not paused (weather and water can still
  move a little). Turn it off to keep the world fully paused, at the cost of unpausing it for a few frames on each change.

## 0.5.4

- **Camera controls can be rebound** (Settings → Camera controls): up, down, faster, slower, zoom in / out and roll left /
  right, each with its own controller button and a Reset. The keyboard keeps WASD, F / Z, 2 / 4 and 1 / 3.

## 0.5.3

- **Scene tab split in three** (World / Link / Pose), so it is no longer one long list.
- **Controller rows have "Reset"** (puts the mod's own button back) instead of "Delete".
- **Changing Link's pose, face or parts no longer jumps the scene.** While the Scene tab is open the world is held by
  freezing the nearby actors (water, sky and particles keep moving a little); every change is written at once, with no
  more unpausing. Closing the menu or leaving the tab brings the full pause back.
- **The fake lights are gone** (they looked bad). They come back when the API can place real lights.

## 0.5.1

- **Preset poses for Link** (Scene tab): a list (look left / right / up / down, head tilted, proud, shy, curious) and a
  button to go back to the game's own. The per-bone sliders are still there under "Advanced pose".
- **Rebinding buttons rewritten.** Press a row's button in Settings → Controls and the menu hides while it waits for
  you (10 s): press the button or the combo, let go, and it is saved and the menu comes back. No action of the mode
  reacts meanwhile, so any button works, including the menu button and the open / close combo.

## 0.5.0

- **Link's body** (Scene tab): hide parts of his model (cap, shield...) and turn his bones on top of his animation
  (head, hands...). Experimental (Preview in the mod API).
- **The scene no longer creeps forward when you change something.** Changing Link's face, pose or parts, or hiding
  characters, used to let the world run about 12 frames. Now the pause is released for only a few frames while the nearby
  characters and Link are held still; only the sky, water and particles can move a little.
- **Open / close with the menu button:** Square (DualSense), X (Xbox) or Y (Switch) opens the menu and closes it again.
- **Rebinding controller buttons works** in Settings → Controls (pick the row, press the button, let go).
- **Reset all settings** button in Settings.

## 0.4.1

- **My looks:** five slots (Basic tab) to save, load and delete your whole style: filter, colour, lens, focus,
  ambience, framing, frame and logo. They are kept for every save.
- **Compare before / after:** hold C (or a controller button you pick in Settings) to see the shot with no effects;
  let go and they come back. The photo itself always keeps them.
- **Opening the mode is now D-pad Down + R3** (D-pad Down + RS on Xbox and Switch). Recent nightlies use L3 + R3 for their Progress window.

## 0.4.0

- **New menu layout** (6 tabs, no title bar) and a slim button bar at the bottom of the screen.
- **Fixed:** after hiding the interface from the menu, Triangle brings it back and the camera keeps working.
- **Photo mode button** in the pause menu (System page).
- Removed the L2 + R2 depth-of-field combo (use the menu, or V).

## 0.3.9

- **Controller rebinding:** you can now change the controller buttons, and the change applies right away.
- **English:** switching the language redraws the whole menu, and the settings in F1 → Mods are now in English.

## 0.3.8

- **Comic filter** (replaces "Caricatura"): ink outlines, flat colours and halftone dots in the shadows.
- **Frames fit any screen:** a PNG frame can ship `Name@16x10.png` / `Name@21x9.png` versions next to `Name.png`;
  the mod measures your screen and uses the closest one. Only `Name` shows in the menu.
- **Camera collision with the world frozen:** with collision on, "Freeze the world" stops nearby characters
  instead of pausing the game, because collision needs physics running (the sky and water keep moving).
- **Hide the menu** with Triangle to check the framing, and the on-screen help is now a one-per-line list that fits
  on screen.
