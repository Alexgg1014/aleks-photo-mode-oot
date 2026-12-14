// La ayuda en pantalla del photo mode. Es UI del mod: las capturas (gfx.screenshot) nunca la incluyen.
// Los botones configurables salen como iconos al estilo de los del juego (un círculo con el símbolo para los botones
// de cara, una plaquita clara para L1 / R1 / L2...), del control que usas (DualSense, Xbox o Switch), o la tecla.
// Se leen del ajuste de cada acción: si los cambias, la ayuda cambia. Dibujados con cajas e iconos de la UI (no son
// imágenes del juego). ButtonPrompt solo da iconos para las acciones del menú, no para las de un mod.

import { pad } from "longshot/input";
import settings from "longshot/settings";
import { english, tr } from "./lang.ts";
import { Box, ButtonPrompt, Image, Text, mount, styles, useGame } from "longshot/ui";

/** Los filtros, en el orden de la opción "filter" de mod.toml; el número es `mode` en effects/grade.glsl. */
export const FILTERS = ["Ninguno", "Blanco y negro", "Sepia", "Cálido", "Frío", "Vintage", "Noir", "Vívido", "Polaroid",
  "Videocámara 90s", "Placa húmeda", "Daguerrotipo", "Cine", "Desvaído", "Bleach bypass", "VHS", "Atardecer pastel",
  "Infrarrojo", "Proceso cruzado", "Technicolor", "Cómic", "Pixel art"];

const s = styles({
  wrap: { flexDirection: "column", alignItems: "center", gap: 8 },
  status: { color: "#ffffff", fontSize: 15, padding: { left: 12, right: 12, top: 3, bottom: 3 },
    background: "#0000008c", borderRadius: 12 },
  bar: { flexDirection: "row", alignItems: "center", gap: 22, padding: { left: 22, right: 22, top: 8, bottom: 8 },
    background: "#000000a6", borderRadius: 24 },
  prompt: { flexDirection: "row", alignItems: "center", gap: 8 },
  label: { color: "#ffffff", fontSize: 16 },
  sep: { size: { width: 1, height: 18 }, background: "#ffffff40" },
  hint: { color: "#ffffffb3", fontSize: 14 },
  chord: { flexDirection: "row", alignItems: "center", gap: 3 },
  img: { size: { width: 26, height: 26 } },
  face: { size: { width: 26, height: 26 }, border: 2, borderColor: "#ffffff", borderRadius: 13, alignItems: "center",
    justifyContent: "center", color: "#ffffff", fontWeight: "bold", fontSize: 15 },
  badge: { minSize: { width: 30, height: 22 }, padding: { left: 6, right: 6 }, background: "#ffffffe6", borderRadius: 11,
    alignItems: "center", justifyContent: "center", color: "#111111", fontWeight: "bold", fontSize: 13 },
  plus: { color: "#ffffffb3", fontWeight: "bold", fontSize: 14 },
});

/** Los botones configurables que muestra la ayuda: el id de su acción y qué hacen. */
const PROMPTS: [string, string][] = [
  ["shot", "Foto"], ["menu", "Opciones"], ["hide_ui", "Ocultar"], ["exit", "Salir"],
];
const EXTRA: [string, string][] = [["hide_link", "Link"], ["next_filter", "Filtro"], ["compare", "Antes / después"]];

type Names = { ml: string; mr: string; zl: string; zr: string; l: string; r: string; dpad: string };
const PS: Names = { ml: "Stick izq.", mr: "Stick der.", zl: "L2", zr: "R2", l: "L1", r: "R1", dpad: "Cruceta" };
const XBOX: Names = { ml: "Stick izq.", mr: "Stick der.", zl: "LT", zr: "RT", l: "LB", r: "RB", dpad: "Cruceta" };
const SWITCH: Names = { ml: "Stick izq.", mr: "Stick der.", zl: "ZL", zr: "ZR", l: "L", r: "R", dpad: "Cruceta" };

/** El chord de cada acción en mod.toml, por si el valor guardado no trae botón. */
const DEFAULT_PAD: Record<string, string> = { shot: "a", menu: "y", exit: "b", hide_ui: "x", hide_link: "ls",
  next_filter: "rs", photo: "dpaddown+rs" };

/** Los botones por posición (los de Switch): cómo se ve cada uno en cada control. */
type Look = { face?: string; icon?: string; badge?: string };
const PAD_PS: Record<string, Look> = { a: { icon: "glyphs/ps_circle.png" }, b: { icon: "glyphs/ps_cross.png" },
  x: { icon: "glyphs/ps_triangle.png" }, y: { icon: "glyphs/ps_square.png" }, plus: { badge: "Options" }, minus: { badge: "Create" }, l: { badge: "L1" }, r: { badge: "R1" },
  zl: { badge: "L2" }, zr: { badge: "R2" }, ls: { badge: "L3" }, rs: { badge: "R3" }, dpaddown: { badge: "Cruceta ↓" } };
const PAD_XBOX: Record<string, Look> = { a: { face: "B" }, b: { face: "A" }, x: { face: "Y" }, y: { face: "X" },
  plus: { badge: "Menú" }, minus: { badge: "Vista" }, l: { badge: "LB" }, r: { badge: "RB" }, zl: { badge: "LT" },
  zr: { badge: "RT" }, ls: { badge: "LS" }, rs: { badge: "RS" }, dpaddown: { badge: "Cruceta ↓" } };
const PAD_SWITCH: Record<string, Look> = { a: { face: "A" }, b: { face: "B" }, x: { face: "X" }, y: { face: "Y" },
  plus: { face: "+" }, minus: { face: "−" }, l: { badge: "L" }, r: { badge: "R" }, zl: { badge: "ZL" },
  zr: { badge: "ZR" }, ls: { badge: "LS" }, rs: { badge: "RS" }, dpaddown: { badge: "Cruceta ↓" } };

/** El ajuste guarda el botón con el nombre del menú ("LStick", "Up"); el pad los llama "ls", "dpadUp". */
const PAD_NAMES: Record<string, string> = { lstick: "ls", rstick: "rs", up: "dpadUp", down: "dpadDown",
  left: "dpadLeft", right: "dpadRight", dpadup: "dpadUp", dpaddown: "dpadDown", dpadleft: "dpadLeft",
  dpadright: "dpadRight" };
export const padChord = (chord: string): string =>
  chord.split("+").map((k) => PAD_NAMES[k.trim().toLowerCase()] ?? k.trim().toLowerCase()).join("+");

function binding(id: string): { key: string | null; pad: string | null } {
  try {
    const v = settings.get(id) as unknown;
    if (typeof v === "string")
      return { key: v, pad: DEFAULT_PAD[id] ?? null };
    const o = (v ?? {}) as { key?: string | null; pad?: string | null };
    return { key: o.key ?? null, pad: o.pad ? padChord(o.pad) : DEFAULT_PAD[id] ?? null };
  } catch {
    return { key: null, pad: DEFAULT_PAD[id] ?? null };
  }
}

function Glyph(props: { button: string; device: string }) {
  const names = props.device === "ps4" || props.device === "ps5" ? PAD_PS : props.device === "nintendo" ? PAD_SWITCH
    : PAD_XBOX;
  const look = names[props.button] ?? { badge: props.button.toUpperCase() };
  if (look.icon)
    return <Image src={look.icon} fit="contain" style={s.img} />;   // dibujados para el mod (glyphs/), al estilo del juego
  if (look.face)
    return <Box style={s.face}><Text>{look.face}</Text></Box>;
  return <Box style={s.badge}><Text>{look.badge}</Text></Box>;
}

/** El botón (o la combinación) o la tecla de una acción, para el control que usas ahora. */
function Cap(props: { id: string; device: string }) {
  const { key, pad: chord } = binding(props.id);
  if (props.device === "keyboard" || !chord)
    return key ? <ButtonPrompt action="key" keyName={key} /> : <Text style={s.plus}>—</Text>;
  const parts = chord.toLowerCase().split("+");
  return (
    <Box style={s.chord}>
      {parts.map((b, i) => (
        <Box style={s.chord}>
          {i > 0 ? <Text style={s.plus}>+</Text> : null}
          <Glyph button={b} device={props.device} />
        </Box>
      ))}
    </Box>
  );
}

function movement(device: string): string {
  if (device === "keyboard")
    return "WASD · mouse · F/Z · 2/4 zoom · 1/3 roll";
  const n = device === "ps4" || device === "ps5" ? PS : device === "nintendo" ? SWITCH : XBOX;
  return `${n.zl}/${n.zr} ${tr("altura")}  ·  ↑↓ zoom  ·  ←→ roll`;
}

const NL = String.fromCharCode(10);

function Help(props: { read: () => string }) {
  const status = useGame(props.read);
  const device = useGame(() => (pad.state().connected ? pad.state().device : "keyboard"));
  useGame(english);   // al cambiar el idioma se vuelve a dibujar
  const prompt = ([id, label]: [string, string]) => (
    <Box style={s.prompt}>
      <Cap id={id} device={device} />
      <Text style={s.label}>{tr(label)}</Text>
    </Box>
  );
  return (
    <Box style={s.wrap}>
      {status.split(NL).map((l) => <Text style={s.status}>{l}</Text>)}
      <Box style={s.bar}>
        {PROMPTS.map(prompt)}
        <Box style={s.sep} />
        {EXTRA.map(prompt)}
        <Box style={s.sep} />
        <Text style={s.hint}>{movement(device)}</Text>
      </Box>
    </Box>
  );
}

/** Muestra la ayuda; `read` da el estado (filtro, FOV...) y se vuelve a leer cada cuadro. */
export function showHelp(read: () => string) {
  return mount(<Help read={read} />, { surface: "hud", region: "bottom", id: "help", title: "Ayuda del modo foto",
    hideWithGame: false });
}
