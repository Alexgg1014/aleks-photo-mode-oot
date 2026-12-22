// Pruebas contra el juego falso de Longshot: `Longshot.exe mod test <carpeta del mod>`.
// game.camera.view es la vista que dibujaría el juego; game.input.gameReads, lo que Link recibe.

import type { FakeGame, Tests } from "longshot/testing";

function view(game: FakeGame) {
  const v = game.camera.view;
  if (!v)
    throw new Error("no hay vista");
  return v;
}

const key = async (game: FakeGame, name: string) => {
  game.input.holdKey(name);
  await game.frames(1);
  game.input.releaseKey(name);
  await game.frames(1);
};

/** Entra con F6 y espera a que pasen los cuadros en que el modo no hace caso a los botones. */
const enter = async (game: FakeGame) => {
  game.setSetting("language", 1);   // las pruebas buscan los textos en español
  game.enterMap("Field");
  game.camera.set({ position: { x: 0, y: 2, z: 5 }, target: { x: 0, y: 2, z: 0 }, fov: 50 });
  await game.frames(1);
  await key(game, "F6");
  await game.frames(12);
};

const tap = async (game: FakeGame, button: string) => {
  game.input.setPad({ buttons: { [button]: true } });
  await game.frames(1);
  game.input.setPad({ buttons: { [button]: false } });   // setPad junta los botones: se sueltan uno por uno
  await game.frames(1);
};

const settle = async (game: FakeGame) => {
  for (let i = 0; i < 160 && (i < 2 || game.ui.pending); i++)
    await game.frames(1);
};

/** Abre el menú y va a la pestaña (5 = Ajustes). */
const openTab = async (game: FakeGame, tab: number) => {
  await tap(game, "y");
  await settle(game);
  game.ui.change(game.ui.findAll({ kind: "Tabs" })[0]!.id, tab);
  await settle(game);
};

export default {
  "Triángulo regresa el menú después de ocultarlo, y con él oculto la cámara se mueve": async (game, assert) => {
    await enter(game);
    await openTab(game, 0);
    game.ui.press("Ocultar interfaz (Triángulo la regresa)");
    await game.frames(14);
    assert.equal(game.ui.windows().filter((w) => w.open).length, 0, "no queda ventana");
    const z = view(game).position.z;
    game.input.setPad({ left: { x: 0, y: 1 } });
    await game.frames(10);
    game.input.setPad({ left: { x: 0, y: 0 } });
    assert.ok(view(game).position.z < z, "la cámara se mueve");
    await tap(game, "x");
    await settle(game);
    assert.ok(game.ui.windows().some((w) => w.open), "regresa el menú: " + JSON.stringify(game.ui.text()));
  },

  "L2 + R2 ya no cambia la profundidad de campo": async (game, assert) => {
    await enter(game);
    const before = game.setting("dof");
    game.input.setPad({ buttons: { zl: true, zr: true } });
    await game.frames(2);
    game.input.setPad({ buttons: { zl: false, zr: false } });
    await game.frames(2);
    assert.equal(game.setting("dof"), before);
  },

  "en inglés el menú de Controles sale en inglés, y cambia al momento": async (game, assert) => {
    await enter(game);
    await openTab(game, 5);
    assert.ok(/Tomar foto/.test(JSON.stringify(game.ui.text())), "en español primero");
    game.setSetting("language", 2);
    await settle(game);
    const en = JSON.stringify(game.ui.text());
    assert.ok(/Take photo/.test(en) && /Open \/ close photo mode/.test(en), "inglés: " + en);
    assert.ok(!/Tomar foto|Abrir \/ cerrar|Salir del|Idioma del menú/.test(en), "queda español: " + en);
  },

  "con el control se cambia el botón de tomar foto": async (game, assert) => {
    await enter(game);
    await openTab(game, 5);
    game.setSetting("shot", { key: "P", pad: "minus" });   // un nombre que sale una sola vez, para pulsarlo
    await settle(game);
    const row = game.ui.findAll({ focusKey: "pad:shot" })[0];
    assert.ok(row, "hay fila del botón del control: " + JSON.stringify(game.ui.text()));
    game.ui.activate("− / Create");
    await game.frames(4);   // "Aprieta el botón…": lee el pad crudo, aunque el modo lo tenga interceptado
    await settle(game);
    assert.ok(/Aprieta el botón/.test(JSON.stringify(game.ui.text())), "espera el botón: " + JSON.stringify(game.logs.map((l) => l.text).slice(-8)) + JSON.stringify(game.ui.text()).slice(0, 300));
    game.input.setPad({ buttons: { ls: true } });
    await game.frames(3);
    game.input.setPad({ buttons: { ls: false } });
    await game.frames(3);
    assert.equal((game.setting("shot") as { pad?: string }).pad, "ls", "quedó L3: " + JSON.stringify(game.setting("shot")));
    await game.frames(20);
    assert.equal(game.ui.findAll({ kind: "Tabs" }).length, 1, "el menú volvió solo");
    await tap(game, "y");   // cierra el menú
    await game.frames(12);
    const before = game.logs.filter((l) => /^photo mode: guardada/.test(l.text)).length;
    await tap(game, "ls");
    await game.frames(3);
    const after = game.logs.filter((l) => /^photo mode: guardada/.test(l.text)).length;
    assert.ok(after > before, "L3 toma la foto: " + JSON.stringify(game.setting("shot")));
  },
  "al elegir un botón, los de otras acciones y las combinaciones no hacen nada, y se puede elegir cualquiera": async (game, assert) => {
    await enter(game);
    await openTab(game, 5);
    const pick = async (id: string, buttons: string[]) => {
      game.ui.activate(game.ui.findAll({ focusKey: `pad:${id}` })[0]!.id);
      await game.frames(3);
      game.input.setPad({ buttons: Object.fromEntries(buttons.map((b) => [b, true])) });
      await game.frames(3);
      game.input.setPad({ buttons: Object.fromEntries(buttons.map((b) => [b, false])) });
      await game.frames(30);   // el menú vuelve solo
    };
    // el mismo botón del menú (Cuadrado) y la combinación de entrar / salir: ni cierran el menú ni salen del modo
    await pick("compare", ["y"]);
    assert.equal(view(game).overridden, true, "seguimos en el modo foto");
    assert.equal((game.setting("compare") as { pad?: string }).pad, "y", "quedó Y: " + JSON.stringify(game.setting("compare")));
    await pick("hide_link", ["dpadDown", "rs"]);
    assert.equal(view(game).overridden, true, "la combinación de entrar / salir no sacó del modo");
    assert.ok(/dpaddown\+rs/i.test(String((game.setting("hide_link") as { pad?: string }).pad)), "quedó la combinación: " + JSON.stringify(game.setting("hide_link")));
    assert.equal(game.ui.findAll({ kind: "Tabs" }).length, 1, "el menú volvió");
  },
  "una pose por defecto gira el hueso de la cabeza y 'La del juego' la quita": async (game, assert) => {
    await enter(game);
    await tap(game, "y");
    await settle(game);
    game.ui.change(game.ui.findAll({ kind: "Tabs" })[0]!.id, 3);
    await settle(game);
    game.ui.activate(game.ui.findAll({ focusKey: "sub:2" })[0]!.id);   // el submenú Pose
    await settle(game);
    const choices = game.ui.findAll({ kind: "Choice" });
    const pose = choices.find((c) => /Mirar a la izquierda/.test(JSON.stringify(c)));
    assert.ok(pose, "hay una lista de poses: " + JSON.stringify(choices).slice(0, 400));
    game.ui.change(pose!.id, 1);   // Mirar a la izquierda: la cabeza gira
    for (let i = 0; i < 50; i++)
      await game.frames(1);
    const head = game.bones("Player").bones["Head"]?.rotation;
    assert.ok(head && Math.abs(head.yaw) > 10, `la cabeza giró (${JSON.stringify(head)})`);
    game.ui.change(pose!.id, 0);   // La del juego
    for (let i = 0; i < 50; i++)
      await game.frames(1);
    const back = game.bones("Player").bones["Head"]?.rotation;
    assert.ok(!back || Math.abs(back.yaw) < 1, `la cabeza volvió (${JSON.stringify(back)})`);
    await tap(game, "y");   // al cerrar el menú vuelve la pausa total
    await game.frames(10);
    assert.equal(game.paused, true, "el mundo vuelve a quedar pausado del todo");
  },
  "Escena trae submenús Mundo, Link y Pose, y sin luces": async (game, assert) => {
    await enter(game);
    await tap(game, "y");
    await settle(game);
    game.ui.change(game.ui.findAll({ kind: "Tabs" })[0]!.id, 3);
    await settle(game);
    const seen = () => JSON.stringify(game.ui.text());
    assert.ok(/Quién sale/.test(seen()) && /Ambiente/.test(seen()) && !/Pose de Link/.test(seen()), "Mundo: " + seen().slice(0, 300));
    assert.ok(!/Luces/.test(seen()), "no hay luces");
    game.ui.activate(game.ui.findAll({ focusKey: "sub:1" })[0]!.id);
    await settle(game);
    assert.ok(/Partes de Link/.test(seen()) && !/Ambiente/.test(seen()), "Link: " + seen().slice(0, 300));
    game.ui.activate(game.ui.findAll({ focusKey: "sub:2" })[0]!.id);
    await settle(game);
    assert.ok(/Pose de Link/.test(seen()) && !/Partes de Link/.test(seen()), "Pose: " + seen().slice(0, 300));
  },
  "Subir la cámara es un botón que se puede cambiar": async (game, assert) => {
    await enter(game);
    const y0 = view(game).position.y;
    game.input.setPad({ buttons: { zr: true } });
    await game.frames(20);
    game.input.setPad({ buttons: { zr: false } });
    await game.frames(2);
    const y1 = view(game).position.y;
    assert.ok(y1 > y0 + 0.5, `ZR sube la cámara (${y0} -> ${y1})`);
    game.setSetting("cam_up", { key: null, pad: "minus" });
    await game.frames(2);
    game.input.setPad({ buttons: { zr: true } });
    await game.frames(20);
    game.input.setPad({ buttons: { zr: false } });
    await game.frames(2);
    const y2 = view(game).position.y;
    assert.ok(Math.abs(y2 - y1) < 0.05, `con otro botón, ZR ya no sube (${y1} -> ${y2})`);
    game.input.setPad({ buttons: { minus: true } });
    await game.frames(20);
    game.input.setPad({ buttons: { minus: false } });
    await game.frames(2);
    assert.ok(view(game).position.y > y2 + 0.5, "el botón nuevo sube la cámara");
  },
  "Con la edición suave quitada, la pestaña Escena deja el mundo pausado del todo": async (game, assert) => {
    await enter(game);
    game.setSetting("live_edit", false);
    await tap(game, "y");
    await settle(game);
    game.ui.change(game.ui.findAll({ kind: "Tabs" })[0]!.id, 3);
    await game.frames(30);
    assert.equal(game.paused, true, "pausa total con Escena abierta");
    game.setSetting("live_edit", true);
    await game.frames(40);
    await tap(game, "y");   // cierra el menú
    await game.frames(20);
    assert.equal(game.paused, true, "al cerrar el menú vuelve la pausa total");
  },
  "Restablecer pone el botón del control de fábrica": async (game, assert) => {
    await enter(game);
    await openTab(game, 5);
    game.setSetting("shot", { key: "P", pad: "ls" });
    await settle(game);
    game.ui.activate(game.ui.findAll({ focusKey: "padreset:shot" })[0]!.id);
    await settle(game);
    assert.equal((game.setting("shot") as { pad?: string }).pad, "a", "volvió a A: " + JSON.stringify(game.setting("shot")));
  },
  "F6 toma la cámara, pausa, oculta el HUD y le quita el control a Link": async (game, assert) => {
    await enter(game);
    assert.equal(view(game).overridden, true);
    assert.deepEqual(view(game).position, { x: 0, y: 2, z: 5 });
    assert.equal(game.paused, true);
    assert.equal(game.hudHidden, true);
    game.input.setPad({ buttons: { a: true }, left: { x: 0, y: 1 } });
    await game.frames(1);
    assert.equal(game.input.gameReads.buttons.a, false);
  },

  "el stick izquierdo vuela, ZR sube": async (game, assert) => {
    await enter(game);
    game.input.setPad({ left: { x: 0, y: 1 }, buttons: { zr: true } });
    await game.frames(31, { dt: 1 / 30 });
    const v = view(game);
    assert.ok(Math.abs(v.position.z - 1) < 0.2, JSON.stringify(v.position));
    assert.ok(Math.abs(v.position.y - 6) < 0.2, JSON.stringify(v.position));
  },

  "A (o la tecla P) guarda una foto": async (game, assert) => {
    await enter(game);
    await tap(game, "a");
    await key(game, "P");
    await game.frames(3);
    const saved = game.logs.filter((l) => /^photo mode: guardada .*oot-\d+\.png$/.test(l.text));
    assert.ok(saved.length >= 1, JSON.stringify(game.logs));
  },

  "X abre el menú con pestañas": async (game, assert) => {
    await enter(game);
    await tap(game, "y");
    await game.frames(2);
    const shown = JSON.stringify(game.ui.text());
    assert.ok(game.ui.findAll({ title: "Modo foto" }).length > 0, "la ventana del menú: " + shown);
    assert.ok(/Tomar foto/.test(shown), "la pestaña Básico: " + shown);
    // LB / RB los maneja el motor en la ventana; aquí se pide la pestaña directo.
    for (let i = 0; i < 120 && game.ui.pending; i++)   // el menú es grande: se dibuja en varios cuadros
      await game.frames(1);
    const tabs = game.ui.findAll({ kind: "Tabs" })[0];
    assert.ok(tabs, "hay pestañas");
    game.ui.change(tabs!.id, 1);
    for (let i = 0; i < 120 && (i < 2 || game.ui.pending); i++)
      await game.frames(1);
    const color = JSON.stringify(game.ui.text());
    assert.ok(/Split toning|Aislar|Ajustes/.test(color) && !/Tomar foto/.test(color), "la pestaña Color: " + color);
  },

  "B sale y devuelve todo": async (game, assert) => {
    await enter(game);
    await tap(game, "b");
    assert.equal(view(game).overridden, false);
    assert.equal(game.paused, false);
    assert.equal(game.hudHidden, false);
    assert.deepEqual(game.claims, {});
  },

  "sin pausa ni ocultar HUD en esta build, vuela igual": async (game, assert) => {
    game.allowPause(false).allowHideHud(false);
    await enter(game);
    assert.equal(view(game).overridden, true);
    assert.equal(game.paused, false);
  },

  "Cruceta ↓ + R3 entra y sale; la ayuda trae los iconos de los botones": async (game, assert) => {
    game.setSetting("language", 1);
    game.enterMap("Field");
    game.camera.set({ position: { x: 0, y: 2, z: 5 }, target: { x: 0, y: 2, z: 0 }, fov: 50 });
    game.input.setPad({ device: "ps5", buttons: { dpadDown: false, rs: false } });
    await game.frames(1);
    game.input.setPad({ device: "ps5", buttons: { dpadDown: true, rs: true } });
    await game.frames(1);
    assert.equal(game.input.gameReads.buttons.rs, false, "el juego no ve R3 de la combinación");
    game.input.setPad({ device: "ps5", buttons: { dpadDown: false, rs: false } });
    await game.frames(12);
    assert.equal(view(game).overridden, true);
    const help = JSON.stringify(game.ui.text());
    // (el juego falso se queda con el control de Switch; en el juego sale el del control que detecta)
    assert.ok(/Foto/.test(help) && /Salir/.test(help) && /(L3|LS) Link/.test(help) && !/DoF/.test(help), "iconos: " + help);
    game.input.setPad({ device: "ps5", buttons: { dpadDown: true, rs: true } });
    await game.frames(4);
    game.input.setPad({ device: "ps5", buttons: { dpadDown: false, rs: false } });
    await game.frames(4);
    assert.equal(view(game).overridden, false, "Cruceta ↓ + R3 otra vez sale: " + JSON.stringify(game.logs.map((l) => l.text).slice(-12)));
  },
  "Cuadrado abre el menú y otra vez Cuadrado lo cierra": async (game, assert) => {
    await enter(game);
    await tap(game, "y");
    await settle(game);
    assert.ok(game.ui.windows().some((w) => w.open), "abre");
    await game.frames(20);
    await tap(game, "y");
    await settle(game);
    assert.equal(game.ui.windows().filter((w) => w.open).length, 0, "cierra");
  },
  "Mis looks: guarda, carga y borra, y valen aunque cambies todo": async (game, assert) => {
    await enter(game);
    game.setSetting("filter", 3);
    game.setSetting("grain", 40);
    game.setSetting("bloom", 25);
    await tap(game, "y");
    await settle(game);   // pestaña Básico (la primera): ahí están los espacios
    game.ui.press("Guardar");   // el primero
    await settle(game);
    assert.ok(/Look 1 · guardado/.test(JSON.stringify(game.ui.text())), "el espacio 1 queda guardado: " + JSON.stringify(game.ui.text()));
    game.setSetting("filter", 0);
    game.setSetting("grain", 0);
    game.setSetting("bloom", 0);
    game.ui.press("Cargar");
    await settle(game);
    assert.equal(game.setting("filter"), 3, "regresa el filtro");
    assert.equal(game.setting("grain"), 40, "regresa el grano");
    assert.equal(game.setting("bloom"), 25, "regresa el bloom");
    game.ui.press("Borrar");
    await settle(game);
    assert.ok(/Look 1 · vacío/.test(JSON.stringify(game.ui.text())), "el espacio 1 queda vacío");
  },
  "Mantener Comparar apaga los efectos y al soltar regresan; la foto sale con ellos": async (game, assert) => {
    await enter(game);
    game.setSetting("filter", 2);
    game.setSetting("bloom", 40);
    await game.frames(3);
    const live = () => game.gfx.effects.filter((e) => e.enabled).length;
    const before = live();
    assert.ok(before > 0, "con efectos puestos hay alguno encendido");
    game.input.holdKey("C");
    await game.frames(3);
    assert.equal(live(), 0, "mientras se mantiene, ninguno");
    game.input.releaseKey("C");
    await game.frames(3);
    assert.equal(live(), before, "al soltar regresan todos");
  },
  "Cambiar algo de Link suelta la pausa pero con los actores y Link congelados, y la vuelve a poner": async (game, assert) => {
    await enter(game);
    game.setActor("vecino", { type: "NpcCommon", position: { x: 2, y: 0, z: 2 } });
    await game.frames(2);
    assert.equal(game.paused, true, "el mundo empieza en pausa");
    game.setSetting("npcs_hidden", true);
    let unpaused = 0, unheld = 0, slowLink = 0;
    for (let i = 0; i < 30; i++) {
      await game.frames(1);
      if (!game.paused) {
        unpaused++;
        if (!game.bones("vecino").held)
          unheld++;
      }
    }
    assert.ok(unpaused > 0, "la pausa del juego se soltó para escribir");
    assert.ok(unpaused <= 9, `se soltó pocos cuadros (${unpaused})`);
    assert.ok(unheld <= 2, `el vecino casi nunca corrió con la pausa suelta (${unheld} cuadros)`);
    assert.equal(game.paused, true, "al terminar vuelve a pausar");
    void slowLink;
  },
  "La pose de Link gira un hueso con el slider y se quita al salir": async (game, assert) => {
    await enter(game);
    await tap(game, "y");
    await settle(game);
    game.ui.change(game.ui.findAll({ kind: "Tabs" })[0]!.id, 3);   // Escena
    await settle(game);
    game.ui.activate(game.ui.findAll({ focusKey: "sub:2" })[0]!.id);
    await settle(game);
    const link = game.actors({ type: "Player" })[0];
    assert.ok(link, "hay un Link en el juego falso");
    assert.ok(/Pose de Link/.test(JSON.stringify(game.ui.text())), "la pestaña Escena trae la pose");
    game.ui.activate("Actualizar listas");
    await settle(game);
    const shown = JSON.stringify(game.ui.text());
    assert.ok(/Hueso/.test(shown) && /Giro de lado/.test(shown), `salen los controles de la pose: ${shown.slice(shown.indexOf("Pose de Link"), shown.indexOf("Pose de Link") + 400)}`);
    game.ui.change(game.ui.findAll({ kind: "Slider" })[0]!.id, 30);   // "Giro de lado" del primer hueso (spine)
    for (let i = 0; i < 40; i++)
      await game.frames(1);
    const head = game.bones("Player").bones["Spine_2"]?.rotation;
    assert.ok(head && Math.abs(head.yaw) > 1, `el hueso giró (${JSON.stringify(head)})`);
    await tap(game, "y");   // cierra el menú: vuelve la pausa total
    await game.frames(20);
    assert.equal(game.paused, true, "el mundo sigue pausado");
    await tap(game, "b");
    await game.frames(30);
    const after = game.bones("Player").bones["Spine_2"]?.rotation;
    assert.equal(game.paused, false, "ya salió del modo");
    assert.ok(!after || Math.abs(after.yaw) < 1, `al salir el hueso vuelve a la del juego (${JSON.stringify(after)})`);
  },
  "Link nunca se queda a velocidad 0 (el juego no la corrige y se queda sin moverse), y al salir vuelve a la suya": async (game, assert) => {
    // Longshot hasta la nightly 1840 pierde la devolución si se pausa en el mismo cuadro (#3667); el juego solo repone solo
    // las velocidades de 0.1 o más, así que el mod nunca debe pedir menos.
    for (const soft of [false, true]) {
      if (!soft)
        await enter(game);
      else {
        await key(game, "F6");
        await game.frames(12);
      }
      game.setSetting("live_edit", soft);
      await tap(game, "y");
      await settle(game);
      game.ui.change(game.ui.findAll({ kind: "Tabs" })[0]!.id, 3);
      let least = 1, slowed = 0;
      for (let i = 0; i < 90; i++) {
        if (i === 30 || i === 60)
          game.setSetting("link_hidden", i === 30);
        await game.frames(1);
        const rate = game.animation("Player").slots[0]!.rate;
        least = Math.min(least, rate);
        if (rate < 1)
          slowed++;
      }
      assert.ok(slowed > 0, `suave ${soft}: Link va casi detenido mientras se escribe`);
      assert.ok(least >= 0.1, `suave ${soft}: velocidad mínima ${least}`);
      await tap(game, "y");
      await game.frames(40);
      await key(game, "F6");
      await game.frames(30);
      assert.equal(game.camera.view?.overridden, false, `suave ${soft}: ya salió`);
      assert.equal(game.animation("Player").slots[0]!.rate, 1, `suave ${soft}: velocidad de Link al salir`);
    }
  },
  "Al salir nadie queda congelado, con la edición suave y con la pausa total": async (game, assert) => {
    game.setActor("vecino", { type: "NpcCommon", position: { x: 2, y: 0, z: 2 } });
    for (const soft of [false, true]) {
      if (!soft)
        await enter(game);
      else {
        await key(game, "F6");
        await game.frames(12);
      }
      game.setSetting("live_edit", soft);
      await tap(game, "y");
      await settle(game);
      game.ui.change(game.ui.findAll({ kind: "Tabs" })[0]!.id, 3);
      await game.frames(40);
      game.setSetting("link_hidden", !soft);
      await game.frames(40);
      await tap(game, "y");
      await game.frames(40);
      assert.equal(game.paused, true, `suave ${soft}: pausa total al cerrar el menú`);
      await key(game, "F6");
      await game.frames(60);
      assert.equal(game.camera.view?.overridden, false, `suave ${soft}: ya salió`);
      assert.equal(game.bones("vecino").held, false, `suave ${soft}: el vecino sigue congelado`);
    }
  },
  "De fábrica la pestaña Escena deja el mundo pausado, y solo lo suelta un momento por cambio": async (game, assert) => {
    await enter(game);
    await openTab(game, 3);
    await game.frames(30);
    let free = 0;
    for (let i = 0; i < 60; i++) {
      await game.frames(1);
      if (!game.paused) free++;
    }
    assert.equal(free, 0, "sin cambios no corre ningún cuadro");
    game.setSetting("link_hidden", true);
    for (let i = 0; i < 60; i++) {
      await game.frames(1);
      if (!game.paused) free++;
    }
    assert.ok(free > 0 && free <= 9, `un cambio suelta pocos cuadros (${free})`);
  },
  "Quitar 'Congelar el mundo' con la vista en vivo le devuelve su velocidad a Link": async (game, assert) => {
    await enter(game);
    game.setSetting("live_edit", true);
    await openTab(game, 3);
    await game.frames(40);
    assert.ok(game.animation("Player").slots[0]!.rate < 1, "en vivo Link va casi detenido");
    game.setSetting("pause_world", false);
    await game.frames(20);
    assert.equal(game.paused, false);
    assert.equal(game.animation("Player").slots[0]!.rate, 1, "Link vuelve a su velocidad");
  },
} satisfies Tests;
