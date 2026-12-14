// Lo que el modo foto le hace al cuerpo de Link: esconder partes de su modelo (los materiales) y girar sus huesos
// (la pose). Las dos cosas son Preview en la API y solo se escriben con el juego en "play": main.ts suelta la pausa
// unos cuadros para eso (con el mundo detenido, ver holdWorld) y esto solo dice qué se quiere y lo aplica.

import { has } from "longshot";
import type { Actor, BonePose } from "longshot";
import actors from "longshot/actors";
import log from "longshot/log";

export interface Turn { yaw: number; pitch: number; roll: number }

/** Lo que se quiere: las partes escondidas (por el nombre del material) y el giro de cada hueso (por su alias). */
export const want = { parts: new Set<string>(), bones: new Map<string, Turn>() };

const hiding = new Set<string>();   // lo que ya se escondió de verdad (para volver a mostrarlo)
let posed = false;

export function linkActor(): Actor | null {
  if (!has("actors.list"))
    return null;
  try {
    return actors.list({ type: "Player", limit: 1 })[0]?.actor ?? null;
  } catch {
    return null;
  }
}

/** Los materiales del modelo de Link, en el orden del modelo ([] si esta build no los da). */
export function partNames(): string[] {
  const link = linkActor();
  if (!link || !has("actors.materials"))
    return [];
  try {
    return (actors.materials(link) ?? []).map((m) => m.name);
  } catch {
    return [];
  }
}

/** Los huesos principales de Link por su nombre estable (head, handR...), o los del modelo si no trae alias. La primera llamada solo busca el esqueleto y
 *  da null: se vuelve a pedir en cuanto el menú se abre otra vez. */
export function boneNames(): string[] {
  const link = linkActor();
  if (!link || !has("actors.pose"))
    return [];
  try {
    const all = actors.pose(link) ?? [];
    const main = all.map((b) => b.alias).filter((a): a is string => a !== null);
    return main.length ? main : all.map((b) => b.name).filter((n) => n !== "");   // sin alias (otro modelo): los nombres
  } catch {
    return [];
  }
}

export function turnOf(bone: string): Turn {
  return want.bones.get(bone) ?? { yaw: 0, pitch: 0, roll: 0 };
}

export function setTurn(bone: string, turn: Turn) {
  if (turn.yaw === 0 && turn.pitch === 0 && turn.roll === 0)
    want.bones.delete(bone);
  else
    want.bones.set(bone, turn);
}

export function wantsAnything(): boolean {
  return want.parts.size > 0 || want.bones.size > 0 || hiding.size > 0 || posed;
}

/** Pone lo que se quiere. Devuelve cuántas cosas no se pudieron (el juego todavía no está en "play"): se reintenta. */
export function applyLook(): number {
  const link = linkActor();
  if (!link)
    return 0;
  let pending = 0;
  if (has("actors.setMaterialVisible")) {
    try {
      for (const name of want.parts) {
        if (hiding.has(name))
          continue;
        if (actors.setMaterialVisible(link, name, false))
          hiding.add(name);
        else
          pending++;
      }
      for (const name of [...hiding]) {
        if (want.parts.has(name))
          continue;
        if (actors.setMaterialVisible(link, name, true))
          hiding.delete(name);
        else
          pending++;
      }
    } catch (err) {
      log.warn("photo mode: no se pudo esconder una parte de Link:", String(err));
    }
  }
  if (has("actors.setPose")) {
    try {
      if (want.bones.size) {
        const list: BonePose[] = [...want.bones].map(([bone, t]) => ({ bone, rotation: { yaw: t.yaw, pitch: t.pitch, roll: t.roll }, mode: "add" }));
        if (actors.setPose(link, list))
          posed = true;
        else
          pending++;
      } else if (posed) {
        actors.clearPose(link);
        posed = false;
      }
    } catch (err) {
      log.warn("photo mode: no se pudo poner la pose:", String(err));
    }
  }
  return pending;
}

/** Al salir: todo lo escondido se muestra y los huesos vuelven a ser los del juego. */
export function releaseLook() {
  const link = linkActor();
  if (link) {
    try {
      for (const name of hiding)
        actors.setMaterialVisible(link, name, true);
      if (posed)
        actors.clearPose(link);
    } catch {
      // el juego lo suelta solo cuando el mod se detiene
    }
  }
  hiding.clear();
  posed = false;
}

/** El menú: "Reiniciar pose y partes". */
export function resetLook() {
  want.parts.clear();
  want.bones.clear();
}
