// "Mis looks": cinco espacios para guardar todo lo que cambia cómo se ve la foto (filtro, color, lente, enfoque,
// ambiente, encuadre, marco y logo) y volver a ponerlo con un botón. Se guardan en el almacén global de Longshot, así
// que valen para todas las partidas y se quedan al cerrar el juego. No tocan la cámara, los botones ni quién sale.

import { global as store } from "longshot/storage";
import settings from "longshot/settings";
import { LOOK_DEFAULTS } from "./defaults.ts";

export const SLOTS = 5;
const KEY = "looks";

type Look = Record<string, unknown>;

function read(): (Look | null)[] {
  let raw: unknown = null;
  try {
    raw = store.get(KEY);
  } catch {
    raw = null;   // sin permiso o sin almacén: los espacios salen vacíos y guardar avisa
  }
  const list = Array.isArray(raw) ? raw : [];
  return Array.from({ length: SLOTS }, (_, i) => {
    const x = list[i];
    return x !== null && typeof x === "object" && !Array.isArray(x) ? x as Look : null;
  });
}

function write(list: (Look | null)[]): boolean {
  try {
    store.set(KEY, list as never);
    return true;
  } catch {
    return false;
  }
}

/** Qué espacios tienen un look guardado. */
export const saved = (): boolean[] => read().map((x) => x !== null);

/** El nombre corto de lo que trae un espacio (su filtro, si tiene), para reconocerlo en la lista. */
export function summary(i: number, filters: string[]): string {
  const l = read()[i];
  if (!l)
    return "";
  const f = typeof l.filter === "number" ? l.filter : 0;
  return f > 0 && filters[f] ? filters[f]! : "";
}

/** Guarda lo que hay ahora en el espacio `i`. */
export function saveLook(i: number): boolean {
  const list = read();
  const look: Look = {};
  for (const id of Object.keys(LOOK_DEFAULTS)) {
    const v = settings.get(id) as unknown;
    if (v !== null && v !== undefined)
      look[id] = v;
  }
  list[i] = look;
  return write(list);
}

/** Pone el look del espacio `i`. Lo que ese look no trae (uno guardado con una versión vieja) se queda de fábrica. */
export function loadLook(i: number): boolean {
  const look = read()[i];
  if (!look)
    return false;
  for (const [id, base] of Object.entries(LOOK_DEFAULTS)) {
    const v = id in look ? look[id] : base;
    if (settings.get(id) !== v) {
      try {
        settings.set(id, v as never);
      } catch {
        /* un valor que ya no es válido (un PNG que no está, una opción que se quitó): se deja como está */
      }
    }
  }
  return true;
}

/** Vacía el espacio `i`. */
export function clearLook(i: number): boolean {
  const list = read();
  list[i] = null;
  return write(list);
}
