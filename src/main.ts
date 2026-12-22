// Alek's Photo Mode para Longshot (Zelda: Ocarina of Time).
//
// F6 (o Menos + clic del stick derecho) congela el juego, oculta el HUD y te da una cámara libre. Los sticks, los
// gatillos y la cruceta se leen como el juego los ve (pad.state(), con tu teclado incluido); el resto son botones
// configurables (acciones de mod.toml) cuyo icono sale en pantalla según tu control. El filtro exclusivo del control
// (pad.intercept, claim `input.pad`) no deja que Link reciba nada mientras el modo está abierto.
//
// El menú (Y / Cuadrado) tiene pestañas como el menú de Longshot: Básico y las opciones avanzadas. Todo se guarda como
// ajustes del mod, así que también sale en F1 → Mods.
//
// Basado en docs/modding/examples/photo-mode de Longshot (GPL-3.0-or-later) y en el Photo Mode SA de Alek.
// Todo lo que toma se suelta al salir, y el juego lo suelta solo si el mod se detiene.

import { has, NotAvailableError } from "longshot";
import type { Actor, CameraOverride, Effect, Handle, Subscription, Vec3 } from "longshot";
import actors from "longshot/actors";
import camera from "longshot/camera";
import game, { update } from "longshot/game";
import gfx from "longshot/gfx";
import { action, pad, pointer, press } from "longshot/input";
import log from "longshot/log";
import settings, { changed } from "longshot/settings";
import { hideGameHud, notify, project } from "longshot/ui";
import { FILTERS, padChord, showHelp } from "./hud.tsx";
import { cancelCapture, capture, captureLive, startCapture, stepCapture } from "./capture.ts";
import { editingScene, openMenu } from "./menu.tsx";
import { POSES, applyLook, applyPreset, boneNames, poseNow, linkActor, partNames, releaseLook, resetLook as resetBody, retryLook, setTurn, turnOf, want, wantsAnything } from "./link.ts";
import type { Turn } from "./link.ts";
import { tr } from "./lang.ts";
import { loaded, placeOverlays, preloadOverlays, screenVirtual, syncOverlays } from "./overlay.ts";

preloadOverlays();   // aquí, al arrancar: crear un billboard tarda más de lo que un callback puede
import { ray } from "longshot/world";

const TURN = 1.6;          // radianes por segundo con el stick a fondo
const ZOOM = 30;           // grados de FOV por segundo
const ROLL = 45;           // grados de giro (roll) por segundo
const DEAD = 0.12;         // zona muerta de los sticks
const QUIET = 10;          // cuadros sin hacer caso a los botones al entrar o al cerrar el menú
const MESSAGE = 240;
const PULSE = 8;           // cuadros que se suelta la pausa para escribir lo de Link y los actores (con el mundo detenido)
const CAPTURE_FRAMES = 600;  // cuadros que se espera un botón al elegirlo en el menú (10 s)
// Link casi detenido mientras se escribe. Nunca menos de 0.1: esas velocidades el juego no las corrige solo, y Longshot
// (hasta la nightly 1840, #3667) pierde la devolución si se pausa en el mismo cuadro: Link se quedaba sin moverse.
const LINK_SLOW = 0.12;
const SETTLE = 12;         // cuadros sin cambios (un slider que se arrastra) antes de soltar la pausa para escribir

const ASPECTS = [0, 2.39, 16 / 9, 4 / 3, 1, 4 / 5, 9 / 16, 1.85, 3 / 2];
const FSTOPS = [1.4, 2, 2.8, 4, 5.6, 8, 11, 16];
// El color de la niebla según el ambiente (lineal): ninguno, mañana, hora dorada, atardecer, noche, nublado, tormenta
const FOG = [[0.62, 0.68, 0.75], [0.75, 0.8, 0.86], [0.95, 0.72, 0.45], [0.8, 0.5, 0.45], [0.05, 0.08, 0.16],
  [0.55, 0.58, 0.6], [0.3, 0.34, 0.33]];

// ---------------------------------------------------------------- los botones (acciones de mod.toml)

// Una acción se queda con la tecla y el botón que tenía al crearse: al cambiar uno hay que hacerla otra vez.
const rebinds = new Map<string, () => void>();
const stale = new Set<string>();   // cambiadas, esperando a que se suelte el control

function bound(id: string, opts?: Parameters<typeof action>[1]) {
  const wired: ["pressed" | "released", () => void][] = [];
  let a = action(id as never, opts);
  const on = (kind: "pressed" | "released") => (fn: () => void) => { wired.push([kind, fn]); a[kind].on(fn); };
  rebinds.set(id, () => {
    a.release();
    a = action(id as never, opts);
    for (const [kind, fn] of wired)
      a[kind].on(fn);
  });
  return { pressed: { on: on("pressed") }, released: { on: on("released") } };
}

// Las combinaciones de entrada se quedan con sus botones: el juego no los ve mientras se aprietan.
const photo = bound("photo", { consume: true });
const shot = bound("shot");
const menu = bound("menu");
const exit = bound("exit");
const hideUi = bound("hide_ui");
const hideLink = bound("hide_link");
const nextFilter = bound("next_filter");
const dofToggle = bound("dof_toggle");
const compare = bound("compare");
let comparing = false;   // mantenida: la foto se ve sin ningún efecto (ver syncEffects)
const hudToggle = bound("hud_toggle", { consume: true });

interface PhotoMode {
  view: CameraOverride;
  held: (Handle | Subscription)[];
  pause: Pause | null;
  hud: Handle | null;
  eye: Vec3;
  anchor: Vec3;            // donde estaba Link (el punto que miraba la cámara del juego) al entrar
  yaw: number;
  pitch: number;
  fov: number;
  startFov: number;
  roll: number;
  help: { unmount(): void } | null;
  uiHidden: boolean;
  minimized: boolean;      // el menú se escondió con Triángulo (ocultar interfaz): Triángulo otra vez lo abre
  menu: { close(): void; unmount(): void } | null;
  menuDead: { unmount(): void } | null;
  quiet: number;
  shot: { wait: number; taking: boolean } | null;
  pulse: number;           // cuadros de una pausa soltada para que los actores tomen lo de ocultar
  reopen: number;          // cuadros que faltan para volver a abrir el menú después de elegir un botón
  live: boolean;           // la pestaña Escena está abierta: pausa suave (ver liveMode)
  dirty: number;           // cuadros que faltan para soltar la pausa por un cambio en espera (0: ninguno)
  guard: Pause | null;     // lo que detiene a los actores cercanos mientras la pausa del juego está suelta
  hidden: Map<string, Actor>;
  step: number;            // cuadros que falta para volver a pausar tras "Avanzar un cuadro"
  orbit: { pivot: Vec3; dist: number } | null;
  clamp: number | null;    // colisión: la cámara no pasa de esta distancia al centro (lo que dijo el último rayo)
  rayBusy: boolean;
  last: string;
  lastAt: number;
}

let on: PhotoMode | null = null;
let ticks = 0;
let chordAt = -1;          // el último cuadro en que se apretó una combinación (L3+R3, ZL+R3)
let playHud: Handle | null = null;   // el HUD oculto con hud_toggle mientras juegas
const restore = new Map<string, Actor>();   // actores a mostrar otra vez al salir: se reintenta hasta que el juego lo toma
let restoreFor = 0;                          // cuadros que quedan para reintentar

/** Si la combinación de control de una acción está apretada en el pad crudo (antes de los filtros). Dentro del modo
 *  la intercepción le quita todo al juego, y una acción con `consume` lee después de ella: no la vería. */
function chordHeld(id: string, fallback: string): boolean {
  let chord = fallback;
  try {
    const v = settings.get(id) as { pad?: string | null } | string | null;
    if (v && typeof v === "object" && v.pad)
      chord = padChord(v.pad);
  } catch {
    // el de mod.toml
  }
  const b = pad.state().buttons as unknown as Record<string, boolean>;
  return chord.split("+").every((k) => b[k.trim()] === true || b[k.trim().toLowerCase()] === true);
}
let exitHeld = false;      // la combinación de salir ya estaba apretada el cuadro anterior
let padExitAt = -1;        // el cuadro en que se salió con la combinación (para que la acción no vuelva a entrar)
let hudHeld = false;
let hideHeld = false;     // el botón de ocultar interfaz ya estaba apretado (para minimizar el menú)

const ready = (s: PhotoMode) => on === s && !s.menu && s.quiet <= 0 && !capture.id;   // capture: se está eligiendo un botón
const say = (s: PhotoMode, text: string) => { s.last = text; s.lastAt = ticks; };

/** Una acción de un solo botón que también es parte de una combinación (Menos, RS, LS): cuenta al soltarla, y solo
 *  si mientras estaba apretada no se completó la combinación. Así Menos+RS sale del modo sin cambiar el filtro. */
function onTap(a: ReturnType<typeof bound>, fn: (s: PhotoMode) => void) {
  let downAt = -1;
  a.pressed.on(() => { downAt = ticks; });
  a.released.on(() => {
    const s = on;
    if (s && ready(s) && downAt >= 0 && chordAt < downAt)
      fn(s);
    downAt = -1;
  });
}

// ---------------------------------------------------------------- efectos

interface Fx { grade: Effect | null; lens: Effect | null; frame: Effect | null; guides: Effect | null; depth: Effect | null }
const fx: Fx = { grade: null, lens: null, frame: null, guides: null, depth: null };
const broken = new Set<keyof Fx>();

function make(key: keyof Fx, opts: Parameters<typeof gfx.effect>[0]): Effect | null {
  if (fx[key] || broken.has(key) || !has("gfx.effect"))
    return fx[key];
  try {
    fx[key] = gfx.effect(opts);
  } catch (err) {
    broken.add(key);
    log.warn(`photo mode: el efecto ${key} no se pudo crear:`, String(err));
  }
  return fx[key];
}

const get = (id: string) => settings.get(id) as number;
const pct = (id: string) => get(id) / 100;

function hexToLinear(hex: string): number[] {
  const n = parseInt(hex.replace("#", ""), 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.pow(v / 255, 2.2));
}

function linkPosition(): Vec3 | null {
  if (!has("actors.list"))
    return null;
  try {
    return actors.list({ type: "Player", limit: 1 })[0]?.position ?? null;
  } catch {
    return null;
  }
}

/** Por qué el DoF con profundidad no corre en esta PC (el renderer lo dice), o null si corre o todavía no se sabe. */
let depthWhy: string | null = null;
function depthProblem(): string | null {
  const e = fx.depth;
  if (broken.has("depth"))
    return "esta build no da la profundidad";
  if (!e)
    return null;
  try {
    const i = e.info();
    if (i.state === "unsupported" || i.state === "stopped") {
      const why = i.reason ?? i.state;
      if (why !== depthWhy)
        log.warn(`photo mode: el DoF con profundidad no corre (${i.state}): ${why}. Se usa el DoF de retrato.`);
      depthWhy = why;
      return why;
    }
  } catch {
    // sin info(): se supone que corre
  }
  depthWhy = null;
  return null;
}

/** El DoF de retrato (sin profundidad): dónde está lo enfocado en la pantalla. */
function portraitFocus(): [number, number] {
  if (get("dof_mode") === 1) {
    const p = linkPosition();
    if (p) {
      try {
        const q = project({ x: p.x, y: p.y + 0.9, z: p.z });
        if (q && q.visible)
          return [q.x / screenVirtual().w, q.y / screenVirtual().h];
      } catch {
        // sin project: al centro
      }
    }
  }
  return [0.5, 0.5];
}

function focusDistance(s: PhotoMode): number {
  const mode = get("dof_mode");
  if (mode === 2)
    return get("dof_focus");
  if (mode === 1) {
    const p = linkPosition();
    if (p)
      return Math.max(0.3, Math.hypot(p.x - s.eye.x, p.y + 1 - s.eye.y, p.z - s.eye.z));
  }
  return -1;   // el shader enfoca lo que está al centro
}

/** Los efectos después del upscale se hacen juntos la primera vez y en este orden, que es el orden en que se dibujan:
 *  lente, color, marco (con viñeta y grano) y cuadrícula. Así el color va después de la lente, como en el Photo
 *  Mode SA. Compilar los cuatro tarda unos 250 ms, una sola vez, con el juego ya en pausa. */
function makeAll() {
  make("lens", { shader: "effects/lens.glsl", at: "afterUpscale" });
  make("grade", { shader: "effects/grade.glsl", at: "afterUpscale" });
  make("frame", { shader: "effects/frame.glsl", at: "afterUpscale" });
  make("guides", { shader: "effects/guides.glsl", at: "afterUpscale" });
}

/** Prende, apaga y actualiza cada efecto según los ajustes. Un efecto apagado no cuesta nada. */
function syncEffects() {
  const s = on;
  if (!s || (comparing && !s.shot)) {   // al comparar, todo apagado; la foto siempre sale con sus efectos
    for (const e of Object.values(fx))
      e?.setEnabled(false);
    return;
  }
  makeAll();

  const aperture = 1.4 / (FSTOPS[get("dof_fstop")] ?? 2.8);   // 1 en f/1.4, 0.09 en f/16
  const portrait = settings.get("dof") === true && depthProblem() !== null
    ? Math.min(1, aperture * 1.6 + 0.1) * (get("dof_max") / 14) : 0;
  const [fxX, fxY] = portrait > 0 ? portraitFocus() : [0.5, 0.5];
  const lensOn = ["chroma", "bloom", "tiltshift", "radial", "rain", "sharpen", "motion", "flare", "drops"]
    .some((id) => get(id) > 0) || get("distortion") !== 0 || portrait > 0;
  if (lensOn)
    fx.lens?.set({
      portrait: [portrait, fxX, fxY, 0.1 + 0.22 * (1 - aperture)],
      chroma: pct("chroma"), distortion: pct("distortion"), bloom: pct("bloom"), tiltshift: pct("tiltshift"),
      tiltPos: pct("tilt_pos"), radial: pct("radial"), rain: pct("rain"), sharpen: pct("sharpen"), motion: pct("motion"),
      motionAngle: get("motion_angle"), flare: pct("flare"), drops: pct("drops"),
    });
  fx.lens?.setEnabled(lensOn);

  const gradeOn = get("filter") !== 0 || get("ambient") !== 0 || get("split") !== 0 || get("isolate") !== 0 ||
    ["exposure", "contrast", "saturation", "temperature", "tint", "gamma", "highlights", "shadows"].some((id) => get(id) !== 0);
  if (gradeOn)
    fx.grade?.set({
      mode: get("filter"), strength: pct("strength"), exposure: pct("exposure"), contrast: pct("contrast"),
      saturation: pct("saturation"), temperature: pct("temperature"), tint: pct("tint"), ambient: get("ambient"),
      ambientStr: pct("ambient_strength"), gamma: pct("gamma"), highlights: pct("highlights"), shadows: pct("shadows"),
      split: get("split"), splitAmt: pct("split_amount"), isolate: get("isolate"),
    });
  fx.grade?.setEnabled(gradeOn);

  const aspect = ASPECTS[get("aspect")] ?? 0;
  const frameOn = aspect > 0 || get("frame") !== 0 || get("vignette") > 0 || get("grain") > 0;
  if (frameOn)
    fx.frame?.set({
      frameColor: [...hexToLinear(String(settings.get("frame_color"))), 1], aspect, frame: get("frame"),
      vignette: pct("vignette"), grain: pct("grain"),
    });
  fx.frame?.setEnabled(frameOn);

  const guidesOn = get("grid") !== 0 && !s.shot;
  if (guidesOn)
    fx.guides?.set({ aspect, grid: get("grid") });
  fx.guides?.setEnabled(guidesOn);

  const dofOn = settings.get("dof") === true;
  const depthOn = dofOn || get("fog") > 0;
  if (depthOn) {
    make("depth", { shader: "effects/dof.glsl", at: "beforeUpscale", inputs: ["depth"] });
    fx.depth?.set({
      fogColor: [...(FOG[get("ambient")] ?? FOG[0]!), 1], focus: focusDistance(s),
      aperture: 1.4 / (FSTOPS[get("dof_fstop")] ?? 2.8), maxRadius: get("dof_max"), dofOn: dofOn ? 1 : 0, fog: pct("fog"),
      preview: get("dof_mode") === 3 && !s.shot ? 1 : 0,
    });
  }
  fx.depth?.setEnabled(depthOn);
}

// ---------------------------------------------------------------- Link y los personajes

function wanted(type: string): boolean {
  if (type === "Player") return settings.get("link_hidden") === true;
  if (type === "NpcCommon") return settings.get("npcs_hidden") === true;
  if (type.startsWith("Enemy_")) return settings.get("enemies_hidden") === true;
  return false;
}

/** Oculta o muestra lo que piden los ajustes. Los actores lo toman en su siguiente actualización, que no llega con
 *  el mundo en pausa: por eso `pulse` suelta la pausa unos cuadros. */
function applyActors(s: PhotoMode): number {
  if (!has("actors.setVisible") || !has("actors.list")) {
    say(s, tr("Ocultar personajes no está en esta build"));
    return 0;
  }
  let count = 0, pending = 0;
  for (const a of actors.list()) {
    const want = wanted(a.type);
    if (want && a.visible !== false) {
      if (actors.setVisible(a.actor, false)) {
        s.hidden.set(a.key, a.actor);
        count++;
      } else {
        pending++;       // fuera de "play" (el juego todavía en pausa): se intenta otra vez el cuadro siguiente
      }
    } else if (!want && s.hidden.has(a.key)) {
      if (actors.setVisible(a.actor, true))
        s.hidden.delete(a.key);
      else
        pending++;       // igual: con el juego en pausa no lo toma, se reintenta
    }
  }
  if (count || !pending)
    log.info(`photo mode: ${count} actores ocultos ahora, ${s.hidden.size} en total`);
  applyFace();
  return pending + applyLook();
}

// ---------------------------------------------------------------- la cara de Link (Preview en la API)

let face = "";             // la expresión elegida en el menú; "" = la del juego

function faceList(): string[] {
  const link = linkActor();
  if (!link || !has("actors.faceNames"))
    return [];
  try {
    return actors.faceNames(link) ?? [];
  } catch {
    return [];
  }
}

function applyFace() {
  if (!has("actors.expression") || !has("actors.setAnimationRules"))
    return;
  const link = linkActor();
  try {
    if (face && link) {
      // Que el juego no le ponga otra cara encima (las del mod nunca se cancelan)
      actors.setAnimationRules([{ type: "Player", slot: actors.animSlots.face, cancel: true }]);
      actors.expression(link, face);
    } else {
      actors.clearAnimationRules();
    }
  } catch (err) {
    log.warn("photo mode: no se pudo cambiar la expresión:", String(err));
  }
}

/** La pausa del mundo: la del juego, o la "suave" (ver softPause). */
type Pause = { release(): void; soft?: boolean; sweep?(): void };

/** Lo que no se pudo devolver al soltar la pausa (un actor congelado, la velocidad de Link): la escritura solo vale en
 *  "play", y con el juego en pausa se queda sin tomar. Se reintenta después de salir hasta que el juego la toma. */
const stuck = { frozen: [] as Actor[], rate: false, tries: 0 };

function retryStuck() {
  if (stuck.tries <= 0)
    return;
  stuck.tries--;
  for (let i = stuck.frozen.length - 1; i >= 0; i--) {
    try {
      if (actors.freeze(stuck.frozen[i]!, false) !== false)
        stuck.frozen.splice(i, 1);
    } catch {
      stuck.frozen.splice(i, 1);   // ya no existe
    }
  }
  if (stuck.rate) {
    const link = linkActor();
    if (!link || !has("actors.clearAnimRate")) {
      stuck.rate = false;
    } else {
      try {
        if (actors.clearAnimRate(link) !== false)
          stuck.rate = false;
      } catch {
        stuck.rate = false;
      }
    }
  }
  if (!stuck.frozen.length && !stuck.rate)
    stuck.tries = 0;
}

const FREEZE_NEAR = 80;    // metros alrededor de Link que se congelan con la pausa suave

/** Congelar sin pausar el juego: con la colisión puesta, la física tiene que seguir corriendo (el rayo de la cámara
 *  solo llega después de un paso de física). Así que en vez de game.pause se detiene a cada actor cercano (hasta 64,
 *  los más cercanos a Link primero). Link no se mueve porque su control lo tiene el modo foto. El cielo, el agua y
 *  las partículas sí siguen. */
function softPause(): Pause | null {
  if (!has("actors.freeze") || !has("actors.list"))
    return null;
  const held = new Map<string, Actor>();
  const sweep = () => {
    if (held.size >= 64)
      return;
    try {
      const at = linkPosition();
      const near = at ? { near: { position: at, within: FREEZE_NEAR }, nearest: true } : {};
      for (const a of actors.list({ ...near, limit: 80 })) {
        if (held.size >= 64)
          break;
        if (a.type === "Player" || held.has(a.key))
          continue;
        try {
          if (actors.freeze(a.actor, true))
            held.set(a.key, a.actor);
        } catch {
          // uno que no se deja: sigue con los demás
        }
      }
    } catch (err) {
      log.info("photo mode: no se pudo congelar a los actores:", String(err));
    }
  };
  sweep();
  return {
    soft: true,
    sweep,
    release() {
      for (const a of held.values()) {
        try {
          if (!actors.freeze(a, false))
            stuck.frozen.push(a);   // fuera de "play" no lo toma: se reintenta al salir
        } catch { /* ya no existe */ }
      }
      held.clear();
    },
  };
}

/** Mientras se edita la escena (pestaña Escena abierta) el mundo se mantiene con la pausa suave: así cada cambio de Link o
 *  de un actor se escribe en el momento, sin soltar la pausa del juego otra vez. Al salir de ahí vuelve la pausa total. */
let liveMode = false;

function tryPause(): Pause | null {
  if (liveMode || (settings.get("collide") === true && has("world.ray"))) {
    const soft = softPause();
    if (soft)
      return soft;
  }
  if (!has("game.pause"))
    return null;
  try {
    return game.pause();
  } catch (err) {
    log.info("photo mode: no se pudo pausar aquí:", String(err));
    return null;
  }
}

/** Pide que se escriba lo de los actores y de Link. Con la pausa del juego hay que soltarla unos cuadros (solo en "play"
 *  se escribe): `settle` espera a que dejen de llegar cambios (un slider) para soltarla una sola vez. */
function refreshActors(s: PhotoMode, settle = 0) {
  if (s.pause && !s.pause.soft) {
    s.dirty = Math.max(1, settle);
  } else {
    applyActors(s);
  }
}

/** Mientras la pausa del juego está suelta, el mundo no se mueve: los actores cercanos se congelan (la pausa suave) y
 *  Link va casi detenido (LINK_SLOW). Solo el cielo, el agua y las partículas llegan a moverse. */
function holdWorld(s: PhotoMode) {
  boneNames();   // con el juego corriendo, la búsqueda del esqueleto de Link termina
  if (!s.guard)
    s.guard = softPause();
  s.guard?.sweep?.();
  const link = linkActor();
  if (link && has("actors.setAnimRate")) {
    try { actors.setAnimRate(link, actors.animSlots.body, LINK_SLOW); } catch { /* sin eso, Link se mueve un poco */ }
  }
}

function releaseRate() {
  const link = linkActor();
  if (link && has("actors.clearAnimRate")) {
    try { actors.clearAnimRate(link); } catch { /* ya se soltó */ }
  }
}

function releaseHold(s: PhotoMode, keepRate = false) {
  s.guard?.release();
  s.guard = null;
  const link = keepRate ? null : linkActor();
  if (link && has("actors.clearAnimRate")) {
    try { actors.clearAnimRate(link); } catch { /* ya se soltó */ }
  }
}

// ---------------------------------------------------------------- entrar y salir

function lookFrom(eye: Vec3, yaw: number, pitch: number): Vec3 {
  return { x: eye.x - Math.sin(yaw) * Math.cos(pitch), y: eye.y + Math.sin(pitch), z: eye.z - Math.cos(yaw) * Math.cos(pitch) };
}

const dead = (v: number) => (Math.abs(v) < DEAD ? 0 : v);

function setGameHud(s: PhotoMode) {
  const show = settings.get("show_game_hud") === true;
  if (show && s.hud) {
    s.hud.release();
    s.hud = null;
  } else if (!show && !s.hud && !playHud) {
    try {
      s.hud = hideGameHud();
      log.info("photo mode: HUD del juego oculto");
    } catch (err) {
      if (!(err instanceof NotAvailableError))
        throw err;
      log.warn("photo mode: esta build no deja ocultar el HUD del juego (hideGameHud no disponible)");
    }
  }
}

function showHelpFor(s: PhotoMode) {
  s.help?.unmount();
  s.help = !s.uiHidden && !s.menu && !s.minimized ? showHelp(() => status(s)) : null;
}

function enter() {
  const now = camera.state();
  if (!now)
    return log.info("photo mode: no hay cámara ahora (pantalla de título o cargando)");
  const held: (Handle | Subscription)[] = [];
  const view = camera.override();   // ClaimError si otro mod tiene la cámara
  held.push(view);
  const p = now.position, t = now.target;
  const dx = p.x - t.x, dy = p.y - t.y, dz = p.z - t.z;
  const fov = now.fov ?? 50;
  const s: PhotoMode = {
    view, held, pause: null, hud: null,
    eye: { ...p }, anchor: { ...t },
    yaw: Math.atan2(dx, dz), pitch: -Math.atan2(dy, Math.hypot(dx, dz)),
    fov, startFov: fov, roll: 0,
    help: null, uiHidden: false, minimized: false, menu: null, menuDead: null, quiet: QUIET, shot: null, pulse: 0, live: false, dirty: 0, guard: null, reopen: 0,
    hidden: new Map(), step: 0, orbit: null, clamp: null, rayBusy: false, last: "", lastAt: 0,
  };
  if (settings.get("pause_world") !== false)
    s.pause = tryPause();
  setGameHud(s);
  // Link no recibe nada mientras el modo está abierto; la cámara lee pad.state() en update.
  held.push(pad.intercept((draft) => draft.cancel(), { exclusive: true }));
  if (has("input.pointer.capture")) {
    const mouse = pointer.capture();
    held.push(mouse);
    held.push(mouse.moved.on((m) => {
      if (on !== s || s.menu)
        return;
      const k = get("mouse") * 0.0005;
      s.yaw -= m.dx * k;
      s.pitch = Math.max(-1.5, Math.min(1.5, s.pitch - m.dy * k * (settings.get("invert_y") === true ? -1 : 1)));
    }));
  }
  on = s;
  comparing = false;
  syncEffects();
  showHelpFor(s);
  syncOverlays(overlayWant());
  for (const [k, a] of restore)   // los que no alcanzaron a volver: este modo se encarga de ellos
    s.hidden.set(k, a);
  restore.clear();
  if (face || s.hidden.size || wantsAnything() || ["link_hidden", "npcs_hidden", "enemies_hidden"].some((id) => settings.get(id) === true))
    refreshActors(s);
  log.info("photo mode: on");
}

function leave(s: PhotoMode) {
  s.menu?.unmount();
  s.menuDead?.unmount();
  s.help?.unmount();
  for (const h of s.held.reverse())
    h[Symbol.dispose]();
  releaseHold(s);
  liveMode = false;
  s.pause?.release();
  stuck.rate = true;             // y lo que no se tomó con la pausa puesta, se reintenta ya en "play"
  stuck.tries = 240;
  s.hud?.release();
  releaseLook();
  for (const [k, a] of s.hidden)
    restore.set(k, a);
  s.hidden.clear();
  restoreFor = 600;
  if (face && has("actors.clearAnimationRules"))
    actors.clearAnimationRules();
  on = null;
  syncEffects();
  syncOverlays(null);
  log.info("photo mode: off");
}

// ---------------------------------------------------------------- el menú

/** Triángulo con el menú abierto: lo esconde para ver la toma (sin ayuda encima); Triángulo otra vez lo vuelve a abrir. */
function minimizeMenu(s: PhotoMode) {
  if (!s.menu || s.minimized || s.shot || s.quiet > 0)   // quiet: no con el mismo apretón que lo abrió
    return;
  s.minimized = true;
  closeMenu(s);
}

/** Cerrar desde el mod no pasa por onClose (eso es solo cuando lo cierra el jugador): hay que anotarlo aquí. */
function closeMenu(s: PhotoMode) {
  s.menu?.close();
  menuClosed(s);
}

function menuClosed(s: PhotoMode) {
  if (on !== s || !s.menu)
    return;
  s.menuDead = s.menu;
  s.menu = null;
  s.quiet = QUIET;
  showHelpFor(s);
}

function toggleMenu(s: PhotoMode) {
  if (s.menu)
    return;
  s.minimized = false;
  s.quiet = QUIET;
  s.help?.unmount();
  s.help = null;
  const handle = openMenu({
    status: () => status(s),
    shot: () => takeShot(s),
    leave: () => leave(s),
    resetCamera: () => resetCamera(s),
    step: () => stepFrame(s),
    faces: faceList,
    face: () => face,
    setFace: (name: string) => { face = name; refreshActors(s); },
    bindPad: (id: string) => bindPad(s, id),
    parts: partNames,
    partHidden: (name: string) => want.parts.has(name),
    setPart: (name: string, hide: boolean) => { if (hide) want.parts.add(name); else want.parts.delete(name); refreshActors(s); },
    poses: () => POSES.map((p) => p.name),
    pose: poseNow,
    setPose: (i: number) => { applyPreset(i); refreshActors(s); },
    bones: boneNames,
    turn: turnOf,
    setTurn: (bone: string, turn: Turn) => { setTurn(bone, turn); refreshActors(s, SETTLE); },
    resetBody: () => { resetBody(); refreshActors(s); },
    frames: () => loaded("frames"),
    logos: () => loaded("logos"),
    close: () => closeMenu(s),
    minimize: () => minimizeMenu(s),
    onClose: () => menuClosed(s),
  });
  s.menu = handle;
}

/** Elegir el botón (o la combinación) de una acción: el menú se esconde, se espera lo que aprietes y al soltarlo se guarda;
 *  el menú vuelve solo. Mientras tanto ninguna acción del modo hace caso (ver `ready`). */
function bindPad(s: PhotoMode, id: string) {
  closeMenu(s);
  startCapture(id, (chord: string) => {
    const cur = settings.get(id) as { key?: string | null } | string | null;
    const key = cur && typeof cur === "object" ? cur.key ?? null : null;
    try {
      settings.set(id, { key, pad: padChord(chord) } as never);
      say(s, `${tr("Listo")}: ${chord.split("+").join(" + ")}`);
    } catch (err) {
      log.warn("photo mode: no se pudo guardar el botón:", String(err));
    }
    s.reopen = 8;
  });
}

function overlayWant() {
  return { frame: String(settings.get("png_frame") ?? ""), logo: String(settings.get("logo") ?? ""),
    logoSize: get("logo_size"), logoPos: get("logo_pos") };
}

/** Deja correr el mundo un cuadro y lo vuelve a pausar (el "Siguiente fotograma" del Photo Mode SA). */
function stepFrame(s: PhotoMode) {
  if (!s.pause || s.pulse > 0)
    return say(s, tr(s.pause ? "Espera..." : "El mundo no está congelado"));
  s.pause.release();
  s.pause = null;
  s.step = 2;
}

// ---------------------------------------------------------------- fotos

const named = () => `oot-${new Date().toISOString().replace(/[^0-9]/g, "").slice(0, 17)}`;

function takeShot(s: PhotoMode) {
  if (s.shot || !has("gfx.screenshot"))
    return;
  // La cuadrícula y el mapa de enfoque se apagan antes: la foto es el siguiente cuadro que se muestra.
  const guides = get("grid") !== 0 || (settings.get("dof") === true && get("dof_mode") === 3);
  s.shot = { wait: guides ? 3 : 1, taking: false };
  syncEffects();
}

function shotStep(s: PhotoMode) {
  const t = s.shot!;
  if (t.taking || --t.wait > 0)
    return;
  t.taking = true;
  const name = named();
  gfx.screenshot({ name }).then((path) => {
    log.info(path ? `photo mode: guardada ${path}` : "photo mode: no se guardó");
    if (on !== s)
      return;
    say(s, path ? `${tr("Foto guardada:")} ${name}.png` : tr("No se pudo guardar la foto"));
    s.shot = null;
    syncEffects();
  });
}

function resetCamera(s: PhotoMode) {
  s.fov = s.startFov;
  s.roll = 0;
  s.view.setFov(s.fov);
  if (has("camera.override.roll"))
    s.view.setRoll(0);
}

// ---------------------------------------------------------------- lo que dice la ayuda

function status(s: PhotoMode): string {
  const hidden = [settings.get("link_hidden") && "Link", settings.get("npcs_hidden") && tr("personajes"),
    settings.get("enemies_hidden") && tr("enemigos")].filter(Boolean).join(", ");
  const dofOn = settings.get("dof") === true;
  const parts = get("filter") ? [tr(FILTERS[get("filter")] ?? "?"), `FOV ${Math.round(s.fov)}°`] : [`FOV ${Math.round(s.fov)}°`];
  if (Math.round(s.roll))
    parts.push(`roll ${Math.round(s.roll)}°`);
  if (dofOn)
    parts.push(`DoF ${[tr("centro"), "Link", `${get("dof_focus")} m`, tr("ver enfoque")][get("dof_mode")] ?? ""}${depthWhy ? tr(" (retrato: esta PC no da la profundidad)") : ""}`);
  if (hidden)
    parts.push(`${tr("Oculto:")} ${hidden}`);
  if (!s.pause)
    parts.push(tr("Mundo en movimiento"));
  const lines = [parts.join("  ·  ")];
  if (s.last && ticks - s.lastAt < MESSAGE)
    lines.push(s.last);
  return lines.join("\n");
}

// ---------------------------------------------------------------- colisión (como la del Photo Mode SA)

/** El centro del que no se separa la cámara: el de la órbita, o Link a la altura del pecho. */
function collisionCentre(s: PhotoMode): Vec3 {
  if (s.orbit)
    return s.orbit.pivot;
  const p = linkPosition();
  return p ? { x: p.x, y: p.y + 1, z: p.z } : s.anchor;
}

/** Un rayo del centro a la cámara cada cuadro (llega al siguiente): si choca con una pared o el suelo, la cámara se
 *  queda 20 cm antes. Con la colisión puesta el mundo se congela con la pausa suave (softPause), que deja correr la
 *  física: con game.pause el rayo no llegaría. */
function collide(s: PhotoMode) {
  if (settings.get("collide") !== true || !has("world.ray")) {
    s.clamp = null;
    return;
  }
  const c = collisionCentre(s);
  const dx = s.eye.x - c.x, dy = s.eye.y - c.y, dz = s.eye.z - c.z;
  const d = Math.hypot(dx, dy, dz);
  if (s.clamp !== null && d > s.clamp && d > 1e-3) {
    const k = s.clamp / d;
    s.eye = { x: c.x + dx * k, y: c.y + dy * k, z: c.z + dz * k };
    if (s.orbit)
      s.orbit.dist = Math.max(0.5, Math.min(s.orbit.dist, s.clamp));
  }
  if (s.rayBusy || d < 0.3)
    return;
  s.rayBusy = true;
  // Un poco más allá de la cámara, para frenar antes de entrar a la pared
  const far = (d + 0.3) / Math.max(d, 1e-3);
  try {
    ray(c, { x: c.x + dx * far, y: c.y + dy * far, z: c.z + dz * far }, { characters: false, water: false }).then((h) => {
      s.rayBusy = false;
      const hit = h as { hit: boolean; distance: number } | null;
      s.clamp = hit && hit.hit ? Math.max(0.3, hit.distance - 0.2) : null;
    }, () => { s.rayBusy = false; });
  } catch (err) {
    s.rayBusy = false;
    log.warn("photo mode: sin colisión:", String(err));
    settings.set("collide", false);
  }
}

// ---------------------------------------------------------------- los botones

photo.pressed.on(() => {
  if (capture.id)
    return;                // se está eligiendo un botón: no abre ni cierra el modo
  chordAt = ticks;
  if (!on && ticks === padExitAt)
    return;                // es la misma combinación con la que se acaba de salir en update
  if (on)
    leave(on);
  else
    enter();
});

hudToggle.pressed.on(() => {
  chordAt = ticks;
  const s = on;
  if (s) {
    // Con control lo lee update del pad crudo; aquí solo la tecla (U)
    if (!hudHeld && !s.menu) {
      s.uiHidden = !s.uiHidden;
      showHelpFor(s);
    }
    return;
  }
  if (playHud) {
    playHud.release();
    playHud = null;
    return;
  }
  try {
    playHud = hideGameHud();
  } catch (err) {
    if (!(err instanceof NotAvailableError))
      throw err;
    log.warn("photo mode: esta build no deja ocultar el HUD del juego");
  }
});

shot.pressed.on(() => { if (on && ready(on)) takeShot(on); });
menu.pressed.on(() => {
  const s = on;
  if (!s)
    return;
  if (s.menu) {
    if (s.quiet <= 0 && !s.shot)
      closeMenu(s);   // el mismo botón que lo abre lo cierra (quiet: no con el apretón que lo abrió)
    return;
  }
  if (ready(s))
    toggleMenu(s);
});
exit.pressed.on(() => { if (on && ready(on)) leave(on); });
hideUi.pressed.on(() => {
  const s = on;
  if (!s) return;
  if (s.menu)
    return minimizeMenu(s);   // con teclado; con control lo lee update del pad crudo
  if (!ready(s)) return;
  if (s.minimized)
    return toggleMenu(s);
  s.uiHidden = !s.uiHidden;
  showHelpFor(s);
});
onTap(hideLink, () => settings.set("link_hidden", settings.get("link_hidden") !== true));
onTap(nextFilter, () => settings.set("filter", (get("filter") + 1) % FILTERS.length));
onTap(dofToggle, () => settings.set("dof", settings.get("dof") !== true));
// Antes / después: mientras se mantiene, la toma se ve sin efectos (ni dentro del menú, que no sale en la foto)
compare.pressed.on(() => { if (on && ready(on) && !comparing) { comparing = true; syncEffects(); } });
compare.released.on(() => { if (comparing) { comparing = false; syncEffects(); } });

// ---------------------------------------------------------------- botón en el menú de pausa (página System)

let enterWait = 0;   // cuadros que quedan para entrar después de elegirlo (hay que cerrar antes la pausa)

function addPauseButton() {
  if (!has("game.pauseMenu.addButton"))
    return;
  try {
    const button = game.pauseMenu.addButton({ label: tr("Modo foto") });
    button.pressed.on(() => {
      enterWait = 600;
      press("plus");   // cierra la pausa del juego
    });
    changed.on((e) => { if (e.id === "language") button.setLabel(tr("Modo foto")); });
  } catch (err) {
    log.warn("photo mode: no se pudo agregar el botón al menú de pausa:", String(err));
  }
}
addPauseButton();

changed.on((e) => {
  const s = on;
  const id = e.id;
  if (rebinds.has(id))
    stale.add(id);
  // Un solo marco a la vez: el dibujado o el PNG (los dos traen película de 35 mm y uno tapaba al otro)
  if (id === "frame" && get("frame") !== 0 && settings.get("png_frame"))
    settings.set("png_frame", "");
  else if (id === "png_frame" && settings.get("png_frame") && get("frame") !== 0)
    settings.set("frame", 0);
  if (s) {
    if (id === "link_hidden" || id === "npcs_hidden" || id === "enemies_hidden")
      refreshActors(s);
    else if (id === "pause_world") {
      if (settings.get("pause_world") !== false && !s.pause && s.pulse === 0)
        s.pause = tryPause();
      else if (settings.get("pause_world") === false && s.pause) {
        s.pause.release();
        s.pause = null;
      }
    } else if (id === "collide" && s.pause && s.pulse === 0 && s.step === 0) {
      s.pause.release();   // la pausa cambia de tipo: con colisión, la suave (la física sigue)
      s.pause = tryPause();
    } else if (id === "show_game_hud")
      setGameHud(s);
    else if (id === "cam_mode")
      s.orbit = null;
  }
  syncEffects();
  if (s && (id === "png_frame" || id === "logo" || id === "logo_size" || id === "logo_pos"))
    syncOverlays(overlayWant());   // ya están cargados: solo se muestran o se esconden
});

// ---------------------------------------------------------------- cada cuadro

update.on((f) => {
  ticks++;
  // El botón recién elegido sigue apretado: se espera a que se suelte para que no cuente como pulsación.
  if (stale.size && !Object.values(pad.state().buttons as unknown as Record<string, boolean>).some(Boolean)) {
    for (const id of stale)
      rebinds.get(id)!();
    stale.clear();
  }
  if (!on) {
    retryStuck();
    retryLook();
  }
  if (restore.size && !on) {   // al salir: mostrar otra vez a los que ocultamos, en cuanto el juego vuelve a "play"
    for (const [k, a] of restore) {
      let ok = false;
      try { ok = actors.setVisible(a, true) !== false; } catch { ok = true; }   // un actor que ya no existe: listo
      if (ok)
        restore.delete(k);
    }
    if (!restore.size)
      log.info("photo mode: los actores ocultos ya se ven otra vez");
    else if (--restoreFor <= 0) {
      log.warn(`photo mode: ${restore.size} actores no se pudieron mostrar otra vez`);
      restore.clear();
    }
  }
  if (enterWait > 0 && !on) {
    enterWait--;
    if (game.state().mode === "play" && camera.state()) {
      enterWait = 0;
      enter();
    } else if (enterWait === 540)
      notify(tr("Cierra la pausa para entrar al modo foto"));
  }
  const s = on;
  // El esqueleto de Link se busca "en el siguiente cuadro del actor": con la pausa del juego puesta no llega, así que
  // se pide de antemano, jugando, para que el menú ya tenga los huesos.
  if (!s && ticks % 90 === 0)
    boneNames();
  if (!s) {
    exitHeld = false;
    return;
  }
  // Las combinaciones dentro del modo se leen del pad crudo (ver chordHeld)
  const exitNow = chordHeld("photo", "dpadDown+rs");
  if (exitNow && !exitHeld && s.quiet <= 0 && !s.menu && !capture.id) {
    chordAt = padExitAt = ticks;
    exitHeld = true;
    leave(s);
    return;
  }
  exitHeld = exitNow;
  if (capture.id) {
    // Elegir un botón: el menú se esconde (sus botones no deben leerse) y el pad crudo dice qué se aprieta.
    stepCapture(pad.state().buttons as unknown as Record<string, boolean>);
    if (capture.id) {
      const live = captureLive();
      say(s, `${tr("Aprieta el botón…")} ${live}`.trim() + ` (${Math.ceil((CAPTURE_FRAMES - capture.frames) / 60)} s)`);
      if (capture.frames > CAPTURE_FRAMES) {
        cancelCapture();
        s.reopen = 8;
        say(s, tr("Sin cambios"));
      }
    }
  }
  if (s.reopen > 0 && !capture.id && --s.reopen === 0)
    toggleMenu(s);
  const hudNow = chordHeld("hud_toggle", "zl+rs");
  if (hudNow && !hudHeld && s.quiet <= 0 && !s.menu) {
    chordAt = ticks;
    s.uiHidden = !s.uiHidden;
    showHelpFor(s);
  }
  hudHeld = hudNow;
  const hideNow = chordHeld("hide_ui", "x");
  if (hideNow && !hideHeld && s.menu)
    minimizeMenu(s);
  hideHeld = hideNow;
  if (s.quiet > 0)
    s.quiet--;
  if (s.menuDead) {
    s.menuDead.unmount();
    s.menuDead = null;
  }
  const live = !!s.menu && editingScene() && settings.get("pause_world") !== false && settings.get("collide") !== true
    && settings.get("live_edit") !== false;
  if (live !== s.live && s.pulse === 0) {
    s.live = live;
    liveMode = live;
    if (live && s.pause && !s.pause.soft) {
      s.dirty = Math.max(s.dirty, 1);   // una sola vez al abrir Escena: se suelta la pausa del juego y queda la suave
    } else if (!live) {
      releaseRate();   // también si se quitó "Congelar el mundo": Link no se queda lento
    }
    if (!live && s.pause?.soft && settings.get("collide") !== true && has("game.pause")) {   // con colisión sigue la suave
      try {
        // En el mismo cuadro: no corre nada entre soltar y pausar, y con la pausa ya puesta nadie se descongelaría.
        s.pause.release();
        s.pause = null;
        s.pause = game.pause();
      } catch (err) {
        log.info("photo mode: no se pudo volver a la pausa total:", String(err));
      }
    }
  }
  if (s.dirty > 0 && --s.dirty === 0) {
    if (s.pulse === 0 && s.pause && !s.pause.soft) {
      s.pause.release();
      s.pause = null;
      s.pulse = PULSE;       // el juego corre unos cuadros: se escribe en cuanto vuelve a "play" y se deja que lo tome
    } else if (s.pulse > 0) {
      applyActors(s);        // ya está en "play": un cambio que llegó con la pausa suelta se escribe ya
      s.pulse = Math.max(s.pulse, 4);
    }
  }
  if (s.pulse > 0) {
    s.pulse--;
    holdWorld(s);
    // Se escribe en cuanto el juego está en "play" otra vez (los primeros cuadros tras soltar la pausa todavía no):
    // se reintenta mientras alguno no se pudo, y se dejan 3 cuadros para que los actores lo tomen.
    if (s.pulse >= 3 && s.pulse < PULSE - 1) {
      if (applyActors(s) === 0 && s.pulse > 3)
        s.pulse = 3;
    } else if (s.pulse === 0) {
      releaseHold(s, liveMode);   // en vivo Link sigue casi detenido mientras editas la escena
      if (settings.get("pause_world") !== false)
        s.pause = tryPause();
    }
  }
  if (s.step > 0 && --s.step === 0)
    s.pause = tryPause();
  if (s.shot)
    shotStep(s);
  if (s.pause?.sweep && ticks % 30 === 0)
    s.pause.sweep();   // los que aparecen después (o los que no se dejaron la primera vez)

  const dt = f.dt;
  const orbiting = get("cam_mode") === 1;
  if (orbiting && !s.orbit) {   // al cambiar a órbita: gira alrededor de Link (o de donde estaba la cámara del juego)
    const p = linkPosition();
    const pivot = p ? { x: p.x, y: p.y + 1, z: p.z } : { ...s.anchor };
    const dx = pivot.x - s.eye.x, dy = pivot.y - s.eye.y, dz = pivot.z - s.eye.z;
    const dist = Math.max(0.5, Math.hypot(dx, dy, dz));
    s.yaw = Math.atan2(-dx, -dz);
    s.pitch = Math.asin(Math.max(-1, Math.min(1, dy / dist)));
    s.orbit = { pivot, dist };
  } else if (!orbiting && s.orbit) {
    s.orbit = null;
  }
  if (s.menu && !s.shot) {
    // Con el menú abierto la cruceta, el stick izquierdo, A, B, L y R son del menú. El stick derecho mira y ZR / ZL
    // avanzan y retroceden, para acomodar la toma sin cerrarlo.
    const pd = pad.state();
    const b = pd.buttons;
    const inv = settings.get("invert_y") === true ? -1 : 1;
    const rx = dead(pd.right.x), ry = dead(pd.right.y) * inv;
    const go = ((chordHeld("cam_up", "zr") ? 1 : 0) - (chordHeld("cam_down", "zl") ? 1 : 0)) * get("speed") * dt;
    if (s.orbit) {
      s.yaw -= rx * TURN * dt;
      s.pitch = Math.max(-1.5, Math.min(1.5, s.pitch + ry * TURN * dt));
      s.orbit.dist = Math.max(0.5, Math.min(get("max_distance"), s.orbit.dist - go));
      const fw = lookFrom({ x: 0, y: 0, z: 0 }, s.yaw, s.pitch);
      s.eye = { x: s.orbit.pivot.x - fw.x * s.orbit.dist, y: s.orbit.pivot.y - fw.y * s.orbit.dist,
        z: s.orbit.pivot.z - fw.z * s.orbit.dist };
    } else {
      s.yaw -= rx * TURN * dt;
      s.pitch = Math.max(-1.5, Math.min(1.5, s.pitch + ry * TURN * dt));
      const fw = lookFrom({ x: 0, y: 0, z: 0 }, s.yaw, s.pitch);
      s.eye = { x: s.eye.x + fw.x * go, y: s.eye.y + fw.y * go, z: s.eye.z + fw.z * go };
    }
  }
  if (!s.menu && !s.shot) {   // la cámara no se mueve con el menú abierto ni mientras se toma la foto
    const pd = pad.state();
    const b = pd.buttons;
    const inv = settings.get("invert_y") === true ? -1 : 1;
    const lx = dead(pd.left.x), ly = dead(pd.left.y), rx = dead(pd.right.x), ry = dead(pd.right.y) * inv;
    const up = (chordHeld("cam_up", "zr") ? 1 : 0) - (chordHeld("cam_down", "zl") ? 1 : 0);
    const speed = get("speed") * (chordHeld("cam_fast", "r") ? 4 : 1) * (chordHeld("cam_slow", "l") ? 0.25 : 1);
    const max = get("max_distance");
    if (s.orbit) {
      s.yaw -= (rx + lx * 0.6) * TURN * dt;
      s.pitch = Math.max(-1.5, Math.min(1.5, s.pitch + ry * TURN * dt));
      s.orbit.dist = Math.max(0.5, Math.min(max, s.orbit.dist - ly * speed * dt));
      s.orbit.pivot.y += up * speed * dt;
      const fw = lookFrom({ x: 0, y: 0, z: 0 }, s.yaw, s.pitch);
      s.eye = { x: s.orbit.pivot.x - fw.x * s.orbit.dist, y: s.orbit.pivot.y - fw.y * s.orbit.dist,
        z: s.orbit.pivot.z - fw.z * s.orbit.dist };
    } else {
      s.yaw -= rx * TURN * dt;
      s.pitch = Math.max(-1.5, Math.min(1.5, s.pitch + ry * TURN * dt));
      const fx_ = -Math.sin(s.yaw), fz = -Math.cos(s.yaw);
      s.eye.x += (fx_ * ly - fz * lx) * speed * dt;
      s.eye.z += (fz * ly + fx_ * lx) * speed * dt;
      s.eye.y += up * speed * dt;
      // No más lejos de Link que la distancia máxima
      const ox = s.eye.x - s.anchor.x, oy = s.eye.y - s.anchor.y, oz = s.eye.z - s.anchor.z;
      const d = Math.hypot(ox, oy, oz);
      if (d > max) {
        const c = max / d;
        s.eye = { x: s.anchor.x + ox * c, y: s.anchor.y + oy * c, z: s.anchor.z + oz * c };
      }
    }
    const zin = chordHeld("zoom_in", "dpadUp"), zout = chordHeld("zoom_out", "dpadDown");
    if ((zin || zout) && !b.rs)   // con R3 es la combinación de salir: no mover el zoom
      s.view.setFov(s.fov = Math.max(5, Math.min(140, s.fov + (zin && !zout ? -ZOOM : zout && !zin ? ZOOM : 0) * dt)));
    const rl = chordHeld("roll_left", "dpadLeft"), rr = chordHeld("roll_right", "dpadRight");
    if ((rl || rr) && has("camera.override.roll"))
      s.view.setRoll(s.roll = Math.max(-180, Math.min(180, s.roll + (rr && !rl ? ROLL : rl && !rr ? -ROLL : 0) * dt)));
  }
  collide(s);
  s.view.setPosition(s.eye);
  s.view.setTarget(s.orbit ? s.orbit.pivot : lookFrom(s.eye, s.yaw, s.pitch));
  placeOverlays(s.eye, s.yaw, s.pitch, s.roll, s.fov);

  if (get("grain") > 0 || get("rain") > 0) {
    const time = (ticks % 1000) / 1000;
    fx.frame?.set({ time });
    fx.lens?.set({ time: s.pause ? 0 : time });   // lluvia quieta con el mundo en pausa
  }
  if (settings.get("dof") === true && ticks % 4 === 0) {
    if (get("dof_mode") === 1)
      fx.depth?.set({ focus: focusDistance(s) });
    const was = depthWhy;
    if (depthProblem() !== was || (depthWhy && get("dof_mode") === 1))
      syncEffects();   // cambió si el DoF de verdad corre, o el retrato sigue a Link
  }
  if (!s.pause && s.hidden.size && ticks % 60 === 0)   // los eventos del juego pueden mostrarlos otra vez
    applyActors(s);
});
