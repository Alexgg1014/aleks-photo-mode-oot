// Marcos y logos PNG, como los del Photo Mode SA. Los efectos de pantalla no pueden leer imágenes, así que van como
// billboards de la capa del mundo (gfx.world, Preview): una imagen que siempre mira a la cámara, puesta justo frente
// a ella y del tamaño de la pantalla (o del logo). Se dibuja dentro de la escena, así que sí sale en la foto.
//
// Las imágenes van en las carpetas frames/ y logos/ del mod (PNG, hasta 2048 por lado). El nombre en el menú sale del
// nombre del archivo: "_" se vuelve espacio. Un marco puede traer versiones para otras pantallas junto a él:
// `Nombre@16x10.png`, `Nombre@21x9.png`... (ancho x alto). No salen en el menú: el mod mide tu pantalla y usa la que
// tiene la forma más parecida.
//
// La API no da el tamaño de la ventana: se mide con ui.project, viendo dónde caen en la pantalla el punto de enfrente
// de la cámara (el centro) y uno un poco más arriba (cuántos píxeles mide un metro a esa distancia).

import { has } from "longshot";
import type { Vec3 } from "longshot";
import files from "longshot/files";
import gfx from "longshot/gfx";
import log from "longshot/log";
import { project } from "longshot/ui";

const H = 2;               // alto con que se crean los marcos, en metros

type Shape = { moveTo(at: Vec3): void; release(): void; setVisible(v: boolean): void };

export function listPngs(folder: string): string[] {
  try {
    return files.list(folder).filter((f) => /\.png$/i.test(f));
  } catch {
    return [];
  }
}

export const pretty = (path: string) => (path.split("/").pop() ?? path).replace(/\.png$/i, "").replace(/_/g, " ");

/** "Nombre@16x10.png" → ["Nombre.png", 1.6]; un marco sin "@": null. */
function variantOf(path: string): [string, number] | null {
  const m = /^(.*)@(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)\.png$/i.exec(path);
  return m ? [`${m[1]}.png`, Number(m[2]) / Number(m[3])] : null;
}

/** Ancho entre alto de un PNG, leído de su cabecera (files.bytes llega en un cuadro siguiente). */
function pngAspect(path: string, done: (a: number) => void) {
  try {
    files.bytes(path).then((raw: ArrayBuffer) => {
      const b = new Uint8Array(raw);
      const w = ((b[16]! << 24) | (b[17]! << 16) | (b[18]! << 8) | b[19]!) >>> 0;
      const h = ((b[20]! << 24) | (b[21]! << 16) | (b[22]! << 8) | b[23]!) >>> 0;
      if (w > 0 && h > 0)
        done(w / h);
    }, () => {});
  } catch {
    // sin cabecera: se queda con el que traía
  }
}

// Crear un billboard con imagen cuesta ~20 ms en el juego (decodifica el PNG ahí mismo) y un callback tiene 5 ms. Así
// que todos se crean una vez al arrancar el mod (el arranque tiene 1 s), escondidos, y luego solo se muestran, se
// esconden y se mueven. El tamaño en pantalla sale de su distancia a la cámara: nunca se vuelven a crear.
const LOGO_H = H * 0.2;    // alto con que se crean los logos

interface Loaded { shape: Shape; aspect: number }
const pool = new Map<string, Loaded>();
const variants = new Map<string, Loaded[]>();   // marco del menú → sus versiones (él incluido)
let frame: Loaded | null = null;                 // la versión que se ve ahora
let frameWant: string | null = null;             // el marco elegido (el del menú)
let logo: Loaded | null = null;
let logoSize = 20;
let logoPos = 0;

function billboard(image: string, size: number, aspect: number): Loaded | null {
  if (!has("gfx.world.billboard"))
    return null;
  try {
    const t0 = Date.now();
    const shape = gfx.world.billboard({ x: 0, y: -1000, z: 0 }, { image, size, occlude: "none", maxDistance: 400, fade: 1 }) as Shape;
    shape.setVisible(false);
    log.info(`photo mode: ${image} cargado en ${Date.now() - t0} ms`);
    const got: Loaded = { shape, aspect };
    pngAspect(image, (a) => { got.aspect = a; });
    return got;
  } catch (err) {
    log.warn(`photo mode: ${image} no se pudo cargar:`, String(err));
    return null;
  }
}

/** Carga todos los PNG de frames/ y logos/. Solo al arrancar el mod: los que agregues después salen al reiniciar el juego. */
const lists: Record<string, string[]> = { frames: [], logos: [] };
export function preloadOverlays() {
  for (const folder of ["frames", "logos"]) {
    for (const f of listPngs(folder)) {
      const v = folder === "frames" ? variantOf(f) : null;
      const b = billboard(f, folder === "frames" ? H : LOGO_H, v ? v[1] : 16 / 9);
      if (!b)
        continue;
      pool.set(f, b);
      if (v) {
        variants.set(v[0], [...(variants.get(v[0]) ?? []), b]);
      } else {
        lists[folder]!.push(f);
        if (folder === "frames")
          variants.set(f, [b, ...(variants.get(f) ?? [])]);
      }
    }
  }
}

/** Los PNG que sí se cargaron (para el menú; sin las versiones @AxB). */
export const loaded = (folder: string) => lists[folder] ?? [];

export interface OverlayWant { frame: string; logo: string; logoSize: number; logoPos: number }

// La pantalla medida: su forma (ancho entre alto) y cuánto mide de alto, en metros, a 1 m de la cámara.
let screenAspect = 16 / 9;
let screenTall = 0;        // 0: todavía sin medir
let measuredAt = -99;
let calls = 0;
let screenPx = { w: 1920, h: 1080 };

/** El tamaño de la pantalla en el espacio virtual de la UI (1080 de alto en 16:9; más alto en 16:10). */
export const screenVirtual = () => screenPx;

/** El marco del menú en la versión que mejor le queda a la pantalla. */
function bestFrame(): Loaded | null {
  if (!frameWant)
    return null;
  const list = variants.get(frameWant) ?? [];
  let best: Loaded | null = null, err = Infinity;
  for (const v of list) {
    const e = Math.abs(Math.log(v.aspect / screenAspect));
    if (e < err) {
      err = e;
      best = v;
    }
  }
  return best ?? pool.get(frameWant) ?? null;
}

function showFrame(f: Loaded | null) {
  if (frame && frame !== f)
    frame.shape.setVisible(false);
  frame = f;
  frame?.shape.setVisible(true);
}

/** Muestra el marco y el logo elegidos y esconde los demás. Barato: se puede llamar al cambiar un ajuste. */
export function syncOverlays(want: OverlayWant | null): boolean {
  frameWant = want?.frame || null;
  showFrame(bestFrame());
  const l = want?.logo ? pool.get(want.logo) ?? null : null;
  if (logo && logo !== l)
    logo.shape.setVisible(false);
  logo = l;
  logo?.shape.setVisible(true);
  if (want) {
    logoSize = want.logoSize;
    logoPos = want.logoPos;
  }
  return true;
}

type V = { x: number; y: number; z: number };
const along = (o: V, a: V, k: number): V => ({ x: o.x + a.x * k, y: o.y + a.y * k, z: o.z + a.z * k });

/** Mide la pantalla con project: el centro y un punto medio metro más arriba, a 1 m de la cámara. */
function measure(eye: Vec3, f: V, u: V) {
  try {
    const c = project(along(eye, f, 1));
    const t = project(along(along(eye, f, 1), u, 0.05));
    if (!c || !t)
      return;
    const k = Math.hypot(c.x - t.x, c.y - t.y) / 0.05;   // píxeles (virtuales) por metro a 1 m
    if (!(k > 0) || !(c.x > 0) || !(c.y > 0))
      return;
    const aspect = c.x / c.y, tall = (2 * c.y) / k;
    if (Math.abs(aspect - screenAspect) > 0.01) {
      screenAspect = aspect;
      log.info(`photo mode: pantalla ${aspect.toFixed(3)}:1`);
      screenTall = tall;
      showFrame(bestFrame());
    }
    screenTall = tall;
    screenPx = { w: 2 * c.x, h: 2 * c.y };
  } catch {
    // sin project en esta build: se queda en 16:9
  }
}

/** Pone los billboards frente a la cámara: cada cuadro, después de moverla. */
export function placeOverlays(eye: Vec3, yaw: number, pitch: number, roll: number, fov: number) {
  calls++;
  if (!frame && !logo)
    return;
  const f = { x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) };
  const rl = Math.hypot(f.z, f.x) || 1;
  let r = { x: -f.z / rl, y: 0, z: f.x / rl };
  let u = { x: r.y * f.z - r.z * f.y, y: r.z * f.x - r.x * f.z, z: r.x * f.y - r.y * f.x };
  if (roll) {
    const a = roll * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    [r, u] = [{ x: r.x * c + u.x * s, y: r.y * c + u.y * s, z: r.z * c + u.z * s },
      { x: u.x * c - r.x * s, y: u.y * c - r.y * s, z: u.z * c - r.z * s }];
  }
  // La pantalla se vuelve a medir cada 15 cuadros (cambia con el zoom); antes de medir, como si fuera 16:9 con este FOV
  if (calls - measuredAt >= 15) {
    measuredAt = calls;
    measure(eye, f, u);
  }
  const tall = screenTall || 2 * Math.tan((fov * Math.PI / 180) / 2);   // alto de la pantalla a 1 m
  const wide = tall * screenAspect;
  if (frame) {
    // Que cubra toda la pantalla: el marco mide H de alto; a la distancia d se ve de H / d de alto (a 1 m)
    const need = Math.max(tall, wide / frame.aspect);
    const d = H / need;
    frame.shape.moveTo(along(along(eye, f, d), u, -H / 2));   // un billboard se para en el centro de su borde de abajo
  }
  if (logo) {
    // Todo en metros a 1 m de la cámara; el logo, creado de LOGO_H, se pone a la distancia en que mide h
    const h = tall * logoSize / 100, w = h * logo.aspect;
    const m = tall * 0.04, halfW = wide / 2, halfH = tall / 2, pos = logoPos;
    const x = pos === 4 ? 0 : (pos === 0 || pos === 2 ? halfW - m - w / 2 : -halfW + m + w / 2);
    const y = pos === 4 ? -h / 2 : (pos <= 1 ? -halfH + m : halfH - m - h);
    const k = LOGO_H / h;
    const at = along(along(along(eye, f, 1), r, x), u, y);
    logo.shape.moveTo({ x: eye.x + (at.x - eye.x) * k, y: eye.y + (at.y - eye.y) * k, z: eye.z + (at.z - eye.z) * k });
  }
}
