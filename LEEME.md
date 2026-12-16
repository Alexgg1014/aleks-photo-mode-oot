# Alek's Photo Mode para Longshot (Zelda: Ocarina of Time) v0.5.5

Pausa el juego y te da una cámara libre con un **menú de opciones con pestañas**, como el de Longshot: filtros,
lente, profundidad de campo con apertura f/, ambiente, marcos (también tus PNG), logos, formatos de cine, cuadrículas,
cámara libre u órbita, ocultar a Link y a los personajes, su cara, avanzar cuadro a cuadro y fotos PNG en una carpeta. Los botones se cambian y en pantalla sale el icono de **tu** control.

## Necesitas Longshot **nightly**

Desde la v0.4.0 necesita la **nightly 1301 o más nueva** (ahí se probó).

## Instalar o actualizar

Con el juego cerrado, copia la carpeta `photo-mode` dentro de la carpeta `mods` de tu perfil (o en el launcher:
Mods → **Add mods**). Al abrir el juego, en **F1 → Mods** acepta los permisos. La v0.3 pide dos nuevos: animar
actores (la cara de Link) y dibujar en el mundo (los marcos PNG y el logo).

## Botones

Todos se cambian en el menú, pestaña **Ajustes**: cada acción tiene una fila para la tecla y otra para el botón del control (un solo botón; con "Restablecer" regresa el de fábrica, también las combinaciones). F1 → Mods solo cambia teclas (ahí el juego no tiene botones del control): para esos usa Ajustes del menú. También se cambian subir, bajar, más rápido, más lento, zoom e inclinación (Ajustes → Control de la cámara). La ayuda en pantalla muestra el icono de tu
control (DualSense, Xbox o Switch) o la tecla.

| Qué | DualSense | Xbox | Switch | Teclado |
|---|---|---|---|---|
| **Abrir / cerrar el modo** | Cruceta ↓ + R3 | Cruceta ↓ + RS | Cruceta ↓ + clic der. | F6 |
| **Tomar foto** | Círculo | B | A | P |
| **Menú de opciones** | Cuadrado | X | Y | O |
| **Salir** | Cruz | A | B | B |
| Ocultar la interfaz | Triángulo | Y | X | H |
| Ocultar a Link | L3 | LS | clic izq. | G |
| Siguiente filtro | R3 | RS | clic der. | N |
| DoF sí / no | (menú) | (menú) | (menú) | V |
| Comparar antes / después (mantén) | (se pone en Ajustes) | (se pone en Ajustes) | (se pone en Ajustes) | C |
| Reiniciar zoom y roll | menú → Cámara | menú → Cámara | menú → Cámara | menú → Cámara |
| Mover / mirar | Sticks | Sticks | Sticks | WASD / flechas, IJKL, mouse |
| Subir / bajar | R2 / L2 | RT / LT | ZR / ZL | F / Z |
| Rápido ×4 / lento ×¼ | R1 / L1 | RB / LB | R / L | R / Q |
| Zoom / roll | Cruceta ↑↓ / ←→ | Cruceta | Cruceta | 2, 4 / 1, 3 |

Ya no se usan Create ni Options: el juego los usa para el mapa y el menú aunque el modo esté abierto. Mientras
aprietas la combinación, el juego no ve esos botones. **L3 + R3 ya no abre el modo foto:** las nightly nuevas lo usan para
su ventana de Progreso, por eso ahora se entra con **Cruceta ↓ + R3**.

**Desde la pausa:** en la página System hay un botón **Modo foto** (acepta el permiso nuevo).

**Jugando, fuera del modo foto:** L2 + R3 (LT + RS, ZL + clic der., o la tecla U) quita y regresa el HUD del juego
(corazones, botones y minimapa).

## El menú

Se abre con **Triángulo / Y / X**. **LB / RB** (L1 / R1) cambian de pestaña, la cruceta se mueve y cambia valores,
**B** (Cruz) regresa a la cámara. Con el menú abierto la cámara se sigue moviendo: **stick derecho** mira y **ZR / ZL**
(R2 / L2) avanzan y retroceden; la cruceta y el stick izquierdo son del menú. **Triángulo** (ocultar interfaz) esconde
el menú para ver la toma completa, y moverte (también el botón **Ocultar interfaz** de Básico); Triángulo otra vez
lo regresa.

- **Básico:** tomar foto, ocultar la interfaz, lo más usado (filtro, fuerza, exposición, formato, ocultar a Link,
  marco PNG), **Mis looks** (5 espacios para guardar, cargar y borrar todo tu estilo: filtro, color, lente, enfoque,
  ambiente, encuadre, marco y logo; valen en todas tus partidas), reiniciar efectos y regresar a la cámara.
- **Color:** 22 filtros con su fuerza, exposición, contraste, gamma, saturación, temperatura, tinte, altas luces,
  sombras, split toning, aislar un color, viñeta, grano y nitidez.
- **Lente:** profundidad de campo (enfoque al centro, en Link o manual; apertura f/1.4 a f/16) y efectos de lente
  (ojo de pez, aberración, bloom, destello, gotas, tilt-shift, desenfoques).
- **Escena:** ocultar a Link, personajes y enemigos; la cara de Link; congelar el mundo y avanzar un cuadro; dejar el
  HUD del juego; ambiente (mañana, atardecer, noche...), niebla y lluvia.
- **Marco:** cuadrículas, formatos, marcos dibujados, marco PNG y logo PNG.
- **Ajustes:** idioma, cámara (libre u órbita, colisión, velocidad), todos los botones y salir.

## Tus marcos y logos

Pon tus PNG (hasta 2048 px por lado; mejor 1280×720 para marcos y 512 px para logos) en las carpetas `frames` y
`logos` del mod y **reinicia el juego**. El nombre
que sale es el del archivo (`_` se vuelve espacio). Ya vienen `Pelicula 35mm`, `Visor de camara` y `Aleks Photo Mode`.
Un marco debe ser 16:9 con el centro transparente; para otras pantallas ponle versiones `@16x10` / `@21x9` (abajo).

## ¿Dónde quedan las fotos?

En `<carpeta de datos de Longshot>\profiles\default\user\screenshots\aleks\photo-mode\`, con nombres
`oot-<fecha y hora>.png`. El juego no deja que un mod guarde en otro lado; para tenerlas en **Imágenes**, crea un
acceso (junction) desde PowerShell, cambiando la ruta por la tuya:

```powershell
New-Item -ItemType Junction -Path "$([Environment]::GetFolderPath('MyPictures'))\Longshot Modo Foto" -Target "D:\ruta\a\Longshot\profiles\default\user\screenshots\aleks\photo-mode"
```

La ayuda dice "Foto guardada" con el nombre. Ni la ayuda, ni el menú, ni la cuadrícula salen en la foto; el filtro,
el formato y el marco sí.

## Qué no se puede (todavía) y qué es experimental

- **Hora y clima reales:** la API de mods no los cambia. El **Ambiente** es un filtro que los imita. Para la hora de
  verdad: F1 → Debug → **Set time**, antes de entrar al modo.
- **Luces:** quité las luces falsas de la 0.5.0 (se veían mal). Vuelven cuando la API deje poner luces de verdad.
- **Del Photo Mode SA no se pudo:** luces reales, cámara lenta / velocidad del tiempo y el visor de fotos
  dentro del juego: la API de mods no los tiene.
- **Marcos PNG y logo:** cargar una imagen tarda unos 20 ms y Longshot detiene un mod que tarda más de 5 ms en un
  cuadro. Por eso el mod carga **todos** los PNG al arrancar (ahí tiene 1 segundo) y luego solo los muestra o los
  esconde. **Si agregas un PNG, reinicia el juego** para que salga en el menú. En el log sale cuánto tardó cada uno
  (`photo mode: ... cargado en N ms`); los de 1280×720 o menos tardan menos. Son imágenes puestas en el mundo justo frente a la cámara (la API no deja que un efecto lea
  un PNG). El mod mide tu pantalla y usa la versión del marco con la forma más parecida (ver "Marcos para otras
  pantallas").
  Con roll la imagen podría no girar igual que la cámara: no se ha probado en el juego.
- **Cuerpo de Link (partes y pose):** experimental (Preview en la API). Los ejes de cada hueso son los del hueso: prueba y
  ajusta. Si tu build no los da, el menú lo dice.
- **Expresión de Link:** experimental (la API la marca "Preview"). Si tu build no da la lista de caras, el menú lo
  dice.
- **Ocultar a Link y personajes, cambiar la cara, Avanzar un cuadro:** el juego lo aplica cuando el actor se
  actualiza, así que el mod suelta la pausa unos cuadros, con los actores cercanos y Link congelados para que la escena no avance. Algún evento del juego puede volver a mostrarlos.
- **DoF y niebla:** el DoF de verdad usa la profundidad de la escena, que solo existe antes del upscale. Con algunas
  combinaciones de upscaler (DLSS) y resolución de render Longshot no llega a ese punto: entonces el mod usa un **DoF de
  retrato** (nítido alrededor de Link o del centro y borroso afuera, con la apertura) y el estado lo dice. El motivo
  exacto sale en el log (`el DoF con profundidad no corre`). La niebla necesita la profundidad de verdad.
- **Los shaders** no se pudieron compilar aquí. Si uno falla, F1 → Mods dice cuál y en qué línea, y el resto sigue
  funcionando.
- **Marco dibujado o PNG:** solo uno a la vez. Elegir uno quita el otro.

## Para desarrolladores

`Longshot.exe mod check photo-mode` revisa el manifiesto y los tipos, `Longshot.exe mod shaders photo-mode --check`
compila los shaders y `Longshot.exe mod test photo-mode` corre `test/photo.test.ts` contra el juego falso. Basado en
el ejemplo `docs/modding/examples/photo-mode` de Longshot (GPL-3.0-or-later).

## Créditos

Hecho por Alek. El código y los shaders se escribieron con ayuda de Claude (IA); el diseño, las pruebas en el juego y
los ajustes son míos.

## Marcos para otras pantallas

Un marco PNG puede traer versiones para pantallas que no son 16:9 junto a él: `Nombre@16x10.png`, `Nombre@21x9.png`
(ancho x alto). En el menú solo sale `Nombre`; el mod mide tu pantalla y usa la versión con la forma más parecida.
