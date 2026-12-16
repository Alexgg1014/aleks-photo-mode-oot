// El menú del modo foto: una ventana con pestañas como el menú de Longshot (LB / RB o L / R cambian de pestaña, la
// cruceta se mueve entre opciones y las cambia, B regresa a la cámara). "Básico" tiene lo de todos los días; las
// demás son las opciones avanzadas, ordenadas como las del Photo Mode SA. Cada fila es un ajuste del mod (SettingRow),
// así que se guarda solo y también sale en F1 → Mods. El menú nunca sale en la foto.

import { Box, Text, Window, mount, settingSpec, styles, useGame, useSetting, useState } from "longshot/ui";
import { Button, Checkbox, Choice, Keybind, Note, Page, PageBody, Section, Slider, Tabs, TextInput } from "longshot/ui/kit";
import { english, tr } from "./lang.ts";
import { LOOK_DEFAULTS, PAD_DEFAULTS, PAD_ONLY } from "./defaults.ts";
import settings from "longshot/settings";
import { pretty } from "./overlay.ts";
import { padChord } from "./hud.tsx";
import { chordLabel } from "./capture.ts";
import type { Turn } from "./link.ts";
import { SLOTS, clearLook, loadLook, saveLook, saved, summary } from "./looks.ts";

export interface MenuCtx {
  status(): string;
  shot(): void;
  leave(): void;
  resetCamera(): void;
  step(): void;
  bindPad(id: string): void;
  faces(): string[];
  face(): string;
  setFace(name: string): void;
  parts(): string[];
  partHidden(name: string): boolean;
  setPart(name: string, hide: boolean): void;
  poses(): string[];
  pose(): number;
  setPose(i: number): void;
  bones(): string[];
  turn(bone: string): Turn;
  setTurn(bone: string, turn: Turn): void;
  resetBody(): void;
  frames(): string[];
  logos(): string[];
  close(): void;
  minimize(): void;
  onClose(): void;
}

const SUBS = ["Mundo", "Link", "Pose"];
let lastSub = 0;
/** ¿Está abierta la pestaña Escena? Ahí se cambian cosas de los actores y de Link, y el mundo se mantiene con la pausa suave. */
export function editingScene(): boolean { return lastTab === 3; }
const TABS = ["Básico", "Color", "Lente", "Escena", "Marco", "Ajustes"];
let lastTab = 0;   // el menú se abre en la última pestaña que usaste

const s = styles({
  // Como el menú de Longshot: la página llena la ventana y cada pestaña se desplaza en lo que queda (si no, la
  // ventana crece más que la pantalla y lo de abajo no se alcanza).
  fill: { flexGrow: 1, flexShrink: 1, flexBasis: 0, flexDirection: "column", minSize: { width: 0, height: 0 } },
  sheet: { flexGrow: 1, flexShrink: 1, flexBasis: 0, flexDirection: "column", minSize: { width: 0, height: 0 },
    background: "#0c0c0ee6", borderRadius: 16, padding: { left: 14, right: 14, top: 14, bottom: 14 }, gap: 10 },
  bind: { flexDirection: "column", gap: 2, margin: { bottom: 8 } },
  bindName: { color: "#ffffff", fontWeight: "bold", fontSize: 15, padding: { left: 6 } },
  // Como el Field del kit, pero el nombre ocupa las líneas que necesite en vez de cortarse con "...".
  line: { flexDirection: "row", alignItems: "center", gap: "$space.4", minSize: { height: "$row" },
    padding: { left: "$space.3" }, border: 2, borderColor: "transparent", borderRadius: "$radius" },
  lineName: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minSize: { width: 0 }, color: "$ink" },
  lineControl: { flexDirection: "column", flexShrink: 0, size: { width: 320 } },
  slotButtons: { flexDirection: "row", gap: 4 },
  padButton: { flexGrow: 3, flexShrink: 1, flexBasis: 0, minSize: { width: 0 }, padding: { left: 2, right: 2 } },
  slotButton: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minSize: { width: 0 }, padding: { left: 2, right: 2 } },
  head: { flexDirection: "column", gap: 2, padding: { left: 6, right: 6 } },
  title: { color: "$accent", fontWeight: "bold", fontSize: 20 },
  status: { color: "#ffffffb3", fontSize: 14 },
});

/** Una fila: el nombre completo y su control. */
function Line(props: { label: string; children?: unknown }) {
  return (
    <Box style={s.line} focusRow>
      <Text style={s.lineName}>{props.label}</Text>
      <Box style={s.lineControl}>{props.children as never}</Box>
    </Box>
  );
}

/** Todo lo que cambia cómo se ve la foto, de vuelta a como viene (no toca la cámara, los botones ni quién sale). */
function resetLook() {
  for (const [id, v] of Object.entries(LOOK_DEFAULTS))
    if (settings.get(id) !== v)
      settings.set(id, v as never);
}

/** Una fila de un ajuste, como la SettingRow de Longshot pero con su nombre, ayuda y opciones en el idioma elegido. */
function Row(props: { id: string; en: boolean }) {
  const spec = settingSpec(props.id);
  const [value, set] = useSetting(props.id as never) as unknown as [unknown, (v: unknown) => void];
  const [draft, setDraft] = useState<string | null>(null);
  if (!spec)
    return null;
  const label = tr(spec.label), help = spec.help ? tr(spec.help) : undefined;
  switch (spec.type) {
    case "toggle":
      return <Checkbox label={label} help={help} value={value === true} onChange={(v: boolean) => set(v)} />;
    case "choice":
      return (
        <Line label={label}>
          <Choice help={help} options={(spec.options ?? []).map((o) => props.id === "grid" && o === "None" && !english() ? "Ninguna" : tr(o))} value={typeof value === "number" ? value : 0}
            onChange={(i: number) => set(i)} />
        </Line>
      );
    case "slider":
      return (
        <Line label={label}>
          <Slider help={help} min={spec.min ?? 0} max={spec.max ?? 1} step={spec.step ?? undefined}
            value={typeof value === "number" ? value : spec.min ?? 0} onChange={(v: number) => set(v)} />
        </Line>
      );
    case "keybind": {
      // Dos filas: la tecla y el botón del control (el Keybind sin `pad` solo escucha el teclado).
      const kept = value !== null && typeof value === "object" ? value as { key: string | null; pad: string | null } : null;
      const button = kept && kept.pad ? kept.pad : "";
      return (
        <Box style={s.bind}>
          <Text style={s.bindName}>{label}</Text>
          {PAD_ONLY.has(props.id) ? null : (
            <Line label={tr("Teclado")}>
              <Keybind help={help} value={kept && kept.key ? kept.key : ""} focusKey={`key:${props.id}`}
                onChange={(k: string) => set({ key: k === "" ? null : k, pad: kept ? kept.pad : null })} />
            </Line>
          )}
          <Line label={tr("Control")}>
            <Box style={s.slotButtons}>
              <Button style={s.padButton} variant="secondary" focusKey={`pad:${props.id}`}
                help={tr("Aprieta el botón (o los dos de una combinación) y suéltalos. El menú se esconde mientras esperas y vuelve solo.")}
                onPress={() => current?.bindPad(props.id)}>{button ? chordLabel(button) : tr("De fábrica")}</Button>
              <Button style={s.slotButton} variant="secondary" focusKey={`padreset:${props.id}`} disabled={button === (PAD_DEFAULTS[props.id] ?? "")}
                help={tr("Pone el botón del control que trae el mod.")}
                onPress={() => set({ key: kept ? kept.key : null, pad: PAD_DEFAULTS[props.id] ?? null })}>{tr("Restablecer")}</Button>
            </Box>
          </Line>
        </Box>
      );
    }
    default:
      return (
        <Line label={label}>
          <TextInput help={help} value={draft ?? (value === null || value === undefined ? "" : String(value))}
            onChange={(x: string) => setDraft(x)}
            onSubmit={(x: string) => { setDraft(null); try { set(x); } catch { /* valor no válido */ } }} />
        </Line>
      );
  }
}

// `en` no se lee: está para que la fila se vuelva a dibujar cuando cambia el idioma (con los mismos props no lo hace).
const rows = (ids: string[]) => ids.map((id) => <Row id={id} en={english()} />);

/** Un PNG de una carpeta del mod, guardado en un ajuste de texto ("" = ninguno). */
function PngPick(props: { id: string; label: string; files: string[]; help: string }) {
  const value = useGame(() => String(settings.get(props.id) ?? ""));
  const options = [tr("Ninguno"), ...props.files.map(pretty)];
  const index = Math.max(0, props.files.indexOf(value) + 1);
  return (
    <Line label={props.label}>
      <Choice label={props.label} help={props.help} options={options} value={index}
        onChange={(i: number) => settings.set(props.id, i === 0 ? "" : props.files[i - 1]!)} />
    </Line>
  );
}

/** Mis looks: cinco espacios para guardar, poner y borrar todo lo que cambia cómo se ve la foto. */
function Looks(props: { en: boolean }) {
  const [rev, setRev] = useState(0);   // cambia al guardar o borrar, para volver a leer los espacios
  const [problem, setProblem] = useState(false);
  const has = saved();
  const filters = (settingSpec("filter")?.options ?? []).map((o) => tr(o));
  const change = (ok: boolean) => { setProblem(!ok); setRev(rev + 1); };
  return (
    <>
      {Array.from({ length: SLOTS }, (_, i) => {
        const note = summary(i, filters);
        const name = `${tr("Look")} ${i + 1} · ${has[i] ? tr("guardado") : tr("vacío")}${note ? ` (${note})` : ""}`;
        return (
          <Line label={name}>
            <Box style={s.slotButtons}>
              <Button style={s.slotButton} variant="secondary" onPress={() => change(saveLook(i))}>{tr("Guardar")}</Button>
              <Button style={s.slotButton} variant="secondary" disabled={!has[i]} onPress={() => { loadLook(i); setRev(rev + 1); }}>{tr("Cargar")}</Button>
              <Button style={s.slotButton} variant="secondary" disabled={!has[i]} onPress={() => change(clearLook(i))}>{tr("Borrar")}</Button>
            </Box>
          </Line>
        );
      })}
      {problem ? <Note tone="danger" small>{tr("No se pudo guardar (esta build no da el almacén de datos)")}</Note> : null}
      <Note tone="muted" small>{tr("Guarda todo lo que cambia cómo se ve la foto: filtro, color, lente, enfoque, ambiente, encuadre, marco y logo. Valen para todas tus partidas. No guardan la cámara ni los botones.")}</Note>
    </>
  );
}

function FacePick(props: { ctx: MenuCtx; en: boolean }) {
  const [faces] = useState(props.ctx.faces());
  const [value, setValue] = useState(props.ctx.face());
  if (!faces.length)
    return <Note tone="muted" small>{tr("Expresión de Link: esta build no da la lista de caras.")}</Note>;
  const options = [tr("La del juego"), ...faces];
  return (
    <Line label={tr("Expresión de Link")}>
      <Choice label={tr("Expresión de Link")} help={tr("Experimental: las caras de Link por su nombre interno.")}
        options={options} value={Math.max(0, faces.indexOf(value) + 1)}
        onChange={(i: number) => { const name = i === 0 ? "" : faces[i - 1]!; setValue(name); props.ctx.setFace(name); }} />
    </Line>
  );
}

/** Esconder partes de Link y girar sus huesos (Preview en la API). */
function BodyPick(props: { ctx: MenuCtx; en: boolean; show: "parts" | "pose" }) {
  const { ctx } = props;
  const [parts, setParts] = useState(ctx.parts());
  const [bones, setBones] = useState(ctx.bones());
  const [bone, setBone] = useState(0);
  const [, redraw] = useState(0);
  const name = bones[bone] ?? "";
  const turn = name ? ctx.turn(name) : { yaw: 0, pitch: 0, roll: 0 };
  const change = (key: keyof Turn) => (v: number) => { ctx.setTurn(name, { ...turn, [key]: v }); redraw((n) => n + 1); };
  if (props.show === "parts") return (
    <>
      <Section title={tr("Partes de Link")} collapsible={false}>
        {parts.length ? parts.map((part) => (
          <Checkbox label={part} value={ctx.partHidden(part)} onChange={(v: boolean) => { ctx.setPart(part, v); redraw((n) => n + 1); }} />
        )) : <Note tone="muted" small>{tr("Esta build no da las partes de Link.")}</Note>}
        <Note tone="muted" small>{tr("Esconde partes del modelo de Link (la gorra, el escudo...). Cada una es un material del modelo.")}</Note>
      </Section>
    </>
  );
  return (
    <>
      <Section title={tr("Pose de Link")} collapsible={false}>
        <Line label={tr("Pose")}>
          <Choice label={tr("Pose")} help={tr("Poses por defecto: giran la cabeza y el torso encima de su animación. Experimental.")}
            options={ctx.poses().map((n) => tr(n))} value={ctx.pose()} onChange={(i: number) => { ctx.setPose(i); redraw((n) => n + 1); }} />
        </Line>
        <Button variant="secondary" onPress={() => { ctx.resetBody(); redraw((n) => n + 1); }}>{tr("Reiniciar pose y partes")}</Button>
      </Section>
      <Section title={tr("Pose avanzada")} collapsible>
        {bones.length ? (
          <>
            <Line label={tr("Hueso")}>
              <Choice label={tr("Hueso")} options={bones} value={bone} onChange={(i: number) => { setBone(i); redraw((n) => n + 1); }} />
            </Line>
            <Line label={tr("Giro de lado")}><Slider min={-90} max={90} step={5} value={turn.yaw} onChange={change("yaw")} /></Line>
            <Line label={tr("Giro arriba / abajo")}><Slider min={-90} max={90} step={5} value={turn.pitch} onChange={change("pitch")} /></Line>
            <Line label={tr("Giro de inclinación")}><Slider min={-90} max={90} step={5} value={turn.roll} onChange={change("roll")} /></Line>
          </>
        ) : <Note tone="muted" small>{tr("Los huesos todavía no se leen: abre y cierra el menú, o aprieta Actualizar.")}</Note>}
        <Note tone="muted" small>{tr("Gira cualquier hueso de Link, uno por uno, encima de su animación. Los ejes son los del hueso: pruébalos y ajusta.")}</Note>
        <Button variant="secondary" onPress={() => { setParts(ctx.parts()); setBones(ctx.bones()); }}>{tr("Actualizar listas")}</Button>
      </Section>
    </>
  );
}

function Menu(props: { ctx: MenuCtx }) {
  const { ctx } = props;
  const status = useGame(ctx.status);
  useGame(english);   // al cambiar el idioma se vuelve a dibujar
  const [tab, setTab] = useState(lastTab);
  const [frames] = useState(ctx.frames());
  const [logos] = useState(ctx.logos());
  const [sub, setSub] = useState(lastSub);
  const pick = (i: number) => { lastTab = i; setTab(i); };
  const pickSub = (i: number) => { lastSub = i; setSub(i); };
  return (
    <Window title={tr("Modo foto")} titleBar={false} popOut={false} dock="start" width={720} height={1000} closeOn="menu"
      onClose={ctx.onClose}>
      <Page><Box style={s.sheet}>
      <Box style={s.head}>
        <Text style={s.title}>{tr("Modo foto")}</Text>
        {status.split("\n").map((l) => <Text style={s.status}>{l}</Text>)}
      </Box>
      <Tabs titles={TABS.map(tr)} selected={tab} style={s.fill} onChange={pick}>
        <Box style={s.fill}><PageBody page="pm0">
          <Button variant="primary" onPress={ctx.shot}>{tr("Tomar foto")}</Button>
          <Button variant="secondary" onPress={ctx.minimize}>{tr("Ocultar interfaz (Triángulo la regresa)")}</Button>
          <Section title={tr("Lo más usado")} collapsible={false}>
            {rows(["filter", "strength", "exposure", "aspect", "link_hidden"])}
            <PngPick id="png_frame" label={tr("Marco PNG")} files={frames}
              help={tr("Una imagen de la carpeta frames del mod. Elegir uno quita el marco dibujado, y al revés.")} />
          </Section>
          <Section title={tr("Mis looks")} collapsible={false}><Looks en={english()} /></Section>
          <Button variant="secondary" onPress={resetLook}>{tr("Reiniciar efectos")}</Button>
          <Button variant="secondary" onPress={ctx.close}>{tr("Regresar a la cámara")}</Button>
        </PageBody></Box>
        <Box style={s.fill}><PageBody page="pm1">
          <Section title={tr("Filtro")} collapsible={false}>{rows(["filter", "strength"])}</Section>
          <Section title={tr("Ajustes de color")} collapsible={false}>
            {rows(["exposure", "contrast", "gamma", "saturation", "temperature", "tint", "highlights", "shadows"])}
          </Section>
          <Section title={tr("Tono")} collapsible={false}>{rows(["split", "split_amount", "isolate"])}</Section>
          <Section title={tr("Textura")} collapsible={false}>{rows(["vignette", "grain", "sharpen"])}</Section>
          <Button variant="secondary" onPress={resetLook}>{tr("Reiniciar efectos")}</Button>
        </PageBody></Box>
        <Box style={s.fill}><PageBody page="pm2">
          <Section title={tr("Enfoque")} collapsible={false}>
            {rows(["dof", "dof_mode", "dof_focus", "dof_fstop", "dof_max"])}
            <Note tone="muted" small>{tr("Experimental: usa la profundidad de la escena. \"Ver enfoque\" no sale en la foto. Si tu PC no da la profundidad, se usa un DoF de retrato alrededor de Link o del centro.")}</Note>
          </Section>
          <Section title={tr("Efectos de lente")} collapsible={false}>
            {rows(["distortion", "chroma", "bloom", "flare", "drops", "tiltshift", "tilt_pos", "radial", "motion", "motion_angle"])}
            <Note tone="muted" small>{tr("Para el ojo de pez con borde redondo: Distorsión al máximo y, en la pestaña Marco, el marco \"Círculo (ojo de pez)\".")}</Note>
          </Section>
        </PageBody></Box>
        <Box style={s.fill}><PageBody page="pm3">
          <Box style={s.slotButtons}>
            {SUBS.map((name, i) => (
              <Button style={s.slotButton} variant={sub === i ? "primary" : "secondary"} focusKey={`sub:${i}`} onPress={() => pickSub(i)}>{tr(name)}</Button>
            ))}
          </Box>
          {sub === 0 ? (
            <>
              <Section title={tr("Quién sale")} collapsible={false}>{rows(["link_hidden", "npcs_hidden", "enemies_hidden"])}</Section>
              <Section title={tr("Tiempo")} collapsible={false}>
                {rows(["pause_world", "live_edit"])}
                <Button variant="secondary" onPress={ctx.step}>{tr("Avanzar un cuadro")}</Button>
                {rows(["show_game_hud"])}
                <Note tone="muted" small>{tr("Ocultar o mostrar a alguien, o cambiar la cara, la pose o las partes de Link, suelta la pausa unos cuadros; el mundo se queda quieto mientras tanto.")}</Note>
              </Section>
              <Section title={tr("Ambiente")} collapsible={false}>
                {rows(["ambient", "ambient_strength", "fog", "rain"])}
                <Note tone="muted" small>{tr("El ambiente es un filtro: la API de mods no cambia la hora ni el clima del juego. Para la hora de verdad usa F1 → Debug → Set time antes de entrar al modo foto.")}</Note>
              </Section>
            </>
          ) : sub === 1 ? (
            <>
              <Section title={tr("Link")} collapsible={false}><FacePick ctx={ctx} en={english()} /></Section>
              <BodyPick ctx={ctx} en={english()} show="parts" />
            </>
          ) : (
            <BodyPick ctx={ctx} en={english()} show="pose" />
          )}
        </PageBody></Box>
        <Box style={s.fill}><PageBody page="pm4">
          <Section title={tr("Encuadre")} collapsible={false}>{rows(["grid", "aspect"])}</Section>
          <Section title={tr("Marco")} collapsible={false}>
            {rows(["frame", "frame_color"])}
            <PngPick id="png_frame" label={tr("Marco PNG")} files={frames}
              help={tr("Imágenes de la carpeta frames del mod. Pon ahí tus PNG y reinicia el juego.")} />
          </Section>
          <Section title={tr("Logo")} collapsible={false}>
            <PngPick id="logo" label={tr("Logo PNG")} files={logos}
              help={tr("Imágenes de la carpeta logos del mod. Pon ahí tus PNG y reinicia el juego.")} />
            {rows(["logo_pos", "logo_size"])}
          </Section>
          <Note tone="muted" small>{tr("La cuadrícula solo es guía: se quita sola al tomar la foto. El formato, los marcos y el logo sí salen.")}</Note>
        </PageBody></Box>
        <Box style={s.fill}><PageBody page="pm5">
          <Section title={tr("Idioma")} collapsible={false}>{rows(["language"])}</Section>
          <Section title={tr("Cámara")} collapsible={false}>
            {rows(["cam_mode", "collide", "speed", "mouse", "invert_y", "max_distance"])}
            <Button variant="secondary" onPress={ctx.resetCamera}>{tr("Reiniciar zoom y roll")}</Button>
          </Section>
          <Section title={tr("Controles")} collapsible={false}>
            {rows(["photo", "shot", "menu", "exit", "hide_ui", "hide_link", "next_filter", "dof_toggle", "compare", "hud_toggle"])}
            <Note tone="muted" small>{tr("Cada acción tiene su tecla y su botón del control; desde aquí el botón es uno solo (las combinaciones de fábrica, como Cruceta ↓ + R3, regresan al borrar). Los iconos de la ayuda cambian solos.")}</Note>
            <Note tone="muted" small>{tr("Con el menú abierto: stick derecho mira, R2 / L2 avanzan y retroceden, y Triángulo (ocultar interfaz) esconde el menú para ver la toma; Triángulo otra vez lo regresa.")}</Note>
          </Section>
          <Section title={tr("Control de la cámara")} collapsible={false}>
            {rows(["cam_up", "cam_down", "cam_fast", "cam_slow", "zoom_in", "zoom_out", "roll_left", "roll_right"])}
            <Note tone="muted" small>{tr("Solo el botón del control: el teclado usa WASD, F / Z, 2 / 4 y 1 / 3 como siempre.")}</Note>
          </Section>
          <Button variant="secondary" onPress={() => { resetLook(); ctx.resetBody(); ctx.resetCamera(); }}>{tr("Restablecer todos los ajustes")}</Button>
          <Button variant="secondary" onPress={ctx.leave}>{tr("Salir del modo foto")}</Button>
        </PageBody></Box>
      </Tabs>
      </Box></Page>
    </Window>
  );
}

/** Abre el menú con el foco (el juego y la cámara no reciben nada mientras está abierto). */
let current: MenuCtx | null = null;   // el menú abierto: las filas de botones le piden elegir un botón

export function openMenu(ctx: MenuCtx) {
  current = ctx;
  return mount(<Menu ctx={ctx} />, { open: true, focus: true });
}
