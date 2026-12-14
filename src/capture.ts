// Poner un botón del control a una acción desde el menú. El Keybind del kit escucha lo que le llega al juego, y dentro
// del modo foto el pad está interceptado (el juego no recibe nada): no vería nada. Así que se lee el pad crudo, igual
// que las combinaciones de entrar y salir (ver chordHeld en main.ts).

export const PAD_ORDER = ["dpadUp", "dpadDown", "dpadLeft", "dpadRight", "zl", "zr", "l", "r", "ls", "rs", "a", "b", "x", "y",
  "plus", "minus"] as const;

export const capture: { id: string | null; baseline: Set<string> | null; seen: Set<string>; frames: number;
  done: ((chord: string) => void) | null } = { id: null, baseline: null, seen: new Set(), frames: 0, done: null };

export function startCapture(id: string, done: (chord: string) => void) {
  capture.id = id;
  capture.baseline = null;   // lo que ya está apretado al empezar no cuenta hasta que se suelte (el botón que eligió la fila)
  capture.seen = new Set();
  capture.frames = 0;
  capture.done = done;
}

export function cancelCapture() {
  capture.id = null;
  capture.done = null;
  capture.baseline = null;
  capture.seen = new Set();
}

/** Lo que se ha visto apretado hasta ahora, como se lee en pantalla. */
export const captureLive = () => chordLabel(PAD_ORDER.filter((k) => capture.seen.has(k)).join("+"));

/** Una vez por cuadro con el pad crudo. Cuando se suelta todo, la combinación son los botones que se vieron apretados. */
export function stepCapture(buttons: Record<string, boolean>) {
  if (!capture.id)
    return;
  capture.frames++;
  const down = PAD_ORDER.filter((k) => buttons[k] === true);
  if (capture.baseline === null)
    capture.baseline = new Set(down);
  for (const k of [...capture.baseline]) {   // lo que ya estaba apretado cuenta cuando se suelta (o si se queda pegado, nunca)
    if (!down.includes(k as never))
      capture.baseline.delete(k);
  }
  const active = down.filter((k) => !capture.baseline!.has(k));
  for (const k of active)
    capture.seen.add(k);
  if (active.length === 0 && capture.seen.size > 0) {
    const chord = PAD_ORDER.filter((k) => capture.seen.has(k)).join("+");
    const done = capture.done;
    cancelCapture();
    done?.(chord);
  }
}

const NAMES: Record<string, string> = { dpadUp: "Cruceta ↑", dpadDown: "Cruceta ↓", dpadLeft: "Cruceta ←",
  dpadRight: "Cruceta →", zl: "ZL / L2", zr: "ZR / R2", l: "L / L1", r: "R / R1", ls: "L3", rs: "R3", plus: "+ / Options",
  minus: "− / Create" };

/** Cómo se lee una combinación guardada ("dpaddown+rs" → "Cruceta ↓ + R3"). */
export function chordLabel(chord: string): string {
  return chord.split("+").map((k) => {
    const key = PAD_ORDER.find((n) => n.toLowerCase() === k.trim().toLowerCase());
    return key ? NAMES[key] ?? key.toUpperCase() : k;
  }).join(" + ");
}
