# Arquitectura

```
┌──────────────────────────── Interfaz (Svelte 5) ─────────────────────────────┐
│ screens/Menu ··· screens/Workshop  (taller de una sola pantalla)             │
│   lib/design-session.svelte.ts   borrador, commit ≤ 120 ms, deshacer, masas  │
│     ├─ lib/playback        reproducción: cabezal sobre la auditoría          │
│     └─ lib/live-audit ─────────► ui/audit.worker.js (Web Worker)             │
│   components/ui/  controles comunes (ParamSlider, SliderField, NumberField,  │
│     Select, Segmented, Tabs, Disclosure, Dialog, Popover, ActionMenu,        │
│     Switch, Button, ...                                                      │
│     Meter, CheckMark, Sym) ◄── lib/ui/* (escala del slider, teclado, menús)  │
│   components/workshop/                                                       │
│     ├─ WorkshopBar + TemplatePicker   trazados, escenarios, dictamen         │
│     ├─ Stage ──────────────────► ui/renderer/* (Canvas 2D, bajo demanda)     │
│     │    ├─ (subida, tren) ─► physics: railGeometryAt · trainPose            │
│     │    ├─ HandleLayer ───────► lib/handles (A, v₀ y F, en metros)          │
│     │    ├─ ViewMenu · capas ──► lib/view-layers (lo que se dibuja)          │
│     │    │    ├─ franja ───────► lib/load-profile (fuerza g por tramo)       │
│     │    │    ├─ flechas ──────► ui/renderer/forces (carro delantero)        │
│     │    │    └─ PointLegend ──► lib/point-legend (qué es cada letra A–F)    │
│     │    ├─ HelpMenu · ShortcutsDialog ► lib/shortcuts                       │
│     │    ├─ IssuePins ► panel «Problema» (IssuePanel ··· ChangeCard)         │
│     │    │                 ► lib/fix-search ► recommendation.worker          │
│     │    ├─ TrackProbe ────────► lib/probe (v, g, N en un punto)             │
│     │    ├─ ReadoutCard (manijas y sonda) ► lib/point-readout,               │
│     │    │                       lib/readout-placement                       │
│     │    └─ ElementLayer ──────► lib/track-edit (puntos, loops, colinas, E)  │
│     ├─ SidePanel: Selection · Element · Rules · Verdict · PassengerEditor    │
│     │    Issue · Estimate · Optimize ► lib/optimizer ► optimization.worker   │
│     ├─ Notices: UndoToast (versión del historial) · descargas · fallas       │
│     └─ TelemetryDrawer (lecturas, alto) ► ChartBoard (grilla, ampliar)       │
│          ··· ChartCard ► ui/charts/* (Chart.js; chart-spec y magnitudes no)  │
│   lab/ReportDialog ············► ui/export (CSV/JSON/PDF)                    │
│   ··· = se descarga la primera vez que se pide (lib/lazy-module)             │
└──────────────────────────────────────────┬───────────────────────────────────┘
                                           ▼
┌──────────────────────── Librería de física (src/physics) ────────────────────┐
│ config ─► track/{elements,layouts,builder,hermite,loop,line,geometry,lift}   │
│        ─► dynamics/{kinematics,forces,energy,booster,lift,train,train-pose}  │
│        ─► integration/{rk4,step} ─► evaluation/{criteria,summary,verdict,    │
│           car-fit} ─► history ─► estimate                                    │
│        ─► run.js  ─► export/csv.js ─► recommendations/* ─► optimization/*    │
│        ─► scenarios.js                                                       │
└──────────────────────────────────────────┬───────────────────────────────────┘
                                           ▼
                               scripts/headless.js  ·  tests/*.test.js
```

## Principios

1. **La física no conoce la interfaz.** Ningún archivo de `src/physics/` importa nada de `src/ui`, `src/components`, `src/screens` ni usa `document`, `window`, `canvas` o `requestAnimationFrame`. La misma librería corre en el navegador, en un Web Worker, en Node (headless) y en vitest.
2. **Funciones puras e inmutables.** `step(state, config, dt)` devuelve siempre un objeto nuevo; `resolveConfig` copia la entrada; `buildTrack` memoriza por geometría y devuelve un objeto que nadie modifica.
3. **Una sola fuente de verdad.** `CONFIG_LIMITS` define los rangos usados por la validación y por los controles; `SCENARIOS` alimenta la guía de la interfaz, el script headless y las pruebas; `toCsv` produce el mismo archivo desde la interfaz y desde Node.
4. **Capas pequeñas.** Geometría, dinámica, integración, evaluación y presentación viven en módulos de 100–300 líneas con responsabilidades únicas. La interfaz se divide en componentes por panel.
5. **Eventos exactos.** El integrador localiza por bisección las entradas a la zona de frenado, por lo que el dictamen no depende del paso de reporte. Los puntos de retorno (v = 0) se resuelven en forma cerrada cuando la fuerza que se opone al movimiento detiene al tren dentro del subpaso, que es lo habitual: con fricción de Coulomb, las etapas de RK4 cambiarían el signo de la fricción y se anularían, y la velocidad quedaría fija. Si la velocidad cambia de signo de otra forma, el retorno se localiza por bisección.

## Flujo de datos en la interfaz

```
manija de A, v₀, F ─► proposeDrag ─────────┐
manija de un elemento ─► proposeElementHandle ─► límites + forma del loop + bisección al último trazado construible
campo del panel ─────────────────┐                              │
                                 ▼                              ▼
   DesignSession.patch / setTrack(borrador) ──► preview = buildTrack(borrador)  (pista y manijas al instante)
                                 │ ≤ 120 ms
                                 ▼
                resolveConfig ──► buildTrack ──válido──► session.config + LiveAudit ──► audit.worker: runSimulation
                                 │ inválido                                                   │
                                 └─► mensaje junto al campo; se conserva el último válido     ▼
                                                                        buildAudit (lenguaje claro)
         deshacer / rehacer (design-history, un paso por gesto)                     │
                                                                                    ▼
                         píldora de dictamen · panel de la parte · VerdictPanel · ReportDialog · CSV/JSON

auditoría vigente (su clave = la configuración) ──► Playback (cabezal t) ──► stateAt(historial, trazado, t)
   ──► Stage (tren con trainPose, estela) · PlaybackPill · TelemetryDrawer (lecturas y cabezal de las gráficas, ≤ 10 Hz al reproducir)

createFrameLoop: requestAnimationFrame solo mientras se reproduce, se arrastra o se anima la cámara;
cualquier otro cambio pide un único cuadro ─► renderSimulation(canvas, escena) ─► Camera
                                                                                      │
        HandleLayer · ElementLayer (DOM) ◄── toX/toY · fromX/fromY ◄──────────────────┘
```

## Decisiones

- **RK4 con subpasos ≤ 1 ms** en lugar de Euler: permite verificar la conservación de la energía a 1e-4 y que las pruebas analíticas con aceleración constante sean exactas.
- **Loop en lágrima parametrizado por (h_L, R)**: reproduce los parámetros del anexo y permite demostrar numéricamente que un loop circular siempre supera 5 g (Tabla 5 del anexo: 6,6 g) mientras una lágrima de igual altura aprueba.
- **Colina construida a partir de (h_c, ρ_c)**: el radio en la cresta es exacto (`ρ_c = w²/6h_c`), por lo que `n_D = 1 − v_D²/(g·ρ_c)` se puede comprobar analíticamente.
- **Dos reglas de contacto**: «siempre apoyado» (`N > 0`, plan del Avance 1) y «ruedas anti-levantamiento» (anexo: `N` puede ser negativa fuera del loop, `n ≥ −1 g`).
- **Auditoría en vivo en lugar de «Aplicar»**: un recorrido completo tarda 30–45 ms, así que cada cambio se simula entero en un Web Worker (solo uno en curso; los cambios intermedios se descartan). El dictamen, el informe y las exportaciones salen siempre del recorrido completo.
- **Reproductor sobre la auditoría** (`lib/playback.svelte.ts`, `lib/playback-state.ts`): la reproducción no vuelve a simular; recorre el historial que ya calculó la auditoría, como un video. El cabezal es un instante (s) que avanza con el reloj por la velocidad elegida (a lo sumo 0,05 s de tiempo real por cuadro), y `stateAt` interpola entre las dos muestras que lo rodean (búsqueda binaria con `timeIndex`; la posición, el ángulo y la curvatura salen de la geometría). Así hay una sola fuente de verdad, las gráficas tienen el recorrido completo desde el principio, y se puede ir a cualquier punto, saltar al final o repetir. Su fuente es la auditoría cuya clave es la configuración vigente: mientras el diseño cambia no hay qué reproducir («Auditando…») y se muestra el tren parado en A. Las gráficas dibujan lo que falta tenue recortando cada curva en el cabezal dentro del plugin de anotaciones, así mover el cabezal solo redibuja (con `update` en cada movimiento, siete gráficas no entraban en un cuadro; las ocho de hoy dan 60 cuadros por segundo).
- **Trazado por elementos** (`track/elements.js`): la geometría es una lista de elementos en metros (`start`, `point` con loop opcional, `hill`, `end`) que se compila a los nodos que ya usaba el constructor. Una configuración sin `track` se traduce con las fórmulas de antes (`legacyElements`), y una prueba de equivalencia contra un fixture capturado antes del cambio (24 casos, a 1e-9) garantiza que los escenarios, los JSON y el CSV de `npm run headless` dan lo mismo. Cada tramo construido sabe a qué elemento pertenece (`section.element`): así un clic en la vía elige el elemento y las correcciones apuntan al loop o la colina que falla.
- **Edición sobre el lienzo con manijas DOM**: A, v₀ y F tienen una manija de un solo grado de libertad (`lib/handles.ts`); los elementos, manijas libres en 2D (puntos y crestas) o de un eje (cima y radio del loop, radio de la cresta, E), todas de `lib/track-edit.ts`. Las ediciones son funciones puras sobre la lista: cada una devuelve una lista nueva y, si la geometría no se puede construir, busca por bisección el último valor construible y explica por qué. Son botones (los de un eje, con `role="slider"`), así que se enfocan, se mueven con el teclado y se prueban con Playwright sin pruebas de impacto en el canvas. Mover E solo cambia la x del final: el resto del trazado queda igual. Agregar, borrar o poner un loop es un paso de deshacer propio (`setTrack(…, { step: true })`).
- **Tramos con función** (fase 7): el aire es una fuerza más (`−½·ρ·C_dA·v²`); el lanzador (`min(m·a_máx, P/v)`) y los frenos de ajuste (`−c·v`) son elementos rectos y horizontales, y el trazado construido expone sus `zones`. El vector de estado suma el trabajo de entrada (`[s, v, E_dis, W_entrada]`) y el balance pasa a `E_m + E_dis = E₀ + W_entrada`. Los bordes de zona son eventos en los dos sentidos y el paso que llega a uno se integra con la fuerza del lado donde está el tren, así el lanzador y los frenos siguen sus soluciones analíticas (pruebas a < 1e-4). La subida por cadena es una propiedad de A (`start.lift`): no cambia el recorrido evaluado, pero da su potencia y su dibujo; sin subida, el primer tramo puede ir en plano.
- **Tren articulado** (`dynamics/train.js`, fase 8): con `trainCars > 1`, `calculateForces` suma las fuerzas de cada carro (s − i·d), con su normal, su zona y su fuerza g; los criterios usan el peor carro y la zona de frenado se integra con RK4 (frenos solo sobre los carros que entraron). Los carros detrás de A van por la subida (su cima curva y la rampa), y la cadena sostiene al tren a v_c mientras tenga carros enganchados (su trabajo entra al balance). Con un carro, el camino es exactamente el de la partícula.
- **Optimizador** (`optimization/`, fase 8): generador puro como el de las correcciones (`variables` con sus rangos y la Tabla 2, `objectives`, `search` con factibilidad, semillas, coordenadas con sección áurea y verificación, `limit` que prueba un paso más para decir qué frena la mejora). `lib/generator-job` lo corre en un Worker o, si no hay, en el hilo principal de a pedazos.
- **Estimador** (`estimate/`, fase 8): función pura sobre una corrida auditada (recorrido, tiempos y capacidad, fuerza g, energía, estructura) con supuestos editables; el panel «Estimación» la llama con la masa del tren del taller.
- **Cámara quieta al editar** (`lib/view-fit.ts`): al soltar una manija la vista no cambia mientras el trazado siga entrando en ella (`needsReframe`); si ya no entra, o si después se abre un panel y el trazado queda afuera, se vuelve a encuadrar.
- **Auditoría dibujada sobre la vía**: el perfil de fuerza g se calcula por tramos de 0,5 m a partir del recorrido auditado. Cada par de muestras cubre todos los tramos que recorre, así no quedan huecos a alta rapidez. El motor detiene el recorrido en el primer incumplimiento, así que la franja termina ahí y el pin lo señala. Las correcciones son las mismas alternativas verificadas de `recommendations/`; se buscan una vez por diseño y se previsualizan como pista fantasma antes de aplicarlas.
- **Problemas en el panel lateral** (`IssuePanel`, `ChangeCard`, `lib/fix-text`): el pin y la lista del Dictamen abren el panel «Problema» (en el teléfono, su hoja), con «‹ Dictamen» si se llegó desde la lista. Cada corrección, y el resultado del optimizador, es una tarjeta cuyo gesto es la acción: el puntero o el foco del teclado la muestran punteada sobre la pista y el clic o Enter la aplican; con el dedo, el primer toque la muestra y el segundo la aplica (siempre dos toques sobre la misma tarjeta, aunque un cursor quieto la haya mostrado). Los renglones usan el símbolo y los decimales del paso del campo que cambian (`fieldByKey`, `lib/element-values`).
- **Aviso con «Deshacer»** (`Notices`, `UndoToast`, `DesignSession.revision`): aplicar una corrección o una optimización avisa abajo al centro del lienzo, sobre las gráficas y sobre la hoja del teléfono. «Deshacer» vale mientras la versión del historial sea la misma que al aplicar (`sameRevision` compara historial, borrador, pasajeros, masa y carros); cualquier otro cambio quita el aviso. Se va solo a los 8 s, salvo con el puntero o el foco encima.
- **Encuadre de la vista previa** (`previewBounds`, `needsReframe` con la hoja): el problema abierto y la pista corregida se encuadran en la parte que no tapa la hoja, solo si no se ven enteros; al quitar la vista previa la cámara no vuelve atrás.
- **Redibujo bajo demanda**: el lienzo no tiene bucle continuo; `createFrameLoop` dibuja un cuadro por cambio y solo anima mientras se reproduce, se arrastra o se mueve la cámara. En reposo la CPU queda en 0 %. Mientras la escala cambia en cada cuadro (animación de zoom, pellizco o rueda, hasta 200 ms después del último evento) se estira la última capa estática del mismo trazado en lugar de crear una por cuadro; la capa a la escala nueva se crea al terminar el gesto.
- **Carga bajo demanda** (`lib/lazy-module.svelte.ts`, `lib/workshop-parts.ts`):
  - El menú solo trae su propio código (≈ 30 KB gzip con su CSS).
  - El taller se precarga en reposo mientras se mira el menú.
  - Las gráficas, el informe, la guía, el editor de pasajeros y el panel de correcciones viajan aparte y se precargan en reposo cuando el taller ya está a la vista. Así abren al instante y no dependen de la red, ni de que los archivos de una versión anterior sigan publicados.
  - Cada `import()` pasa por `LazyModule`, que guarda una sola promesa. Si falla, el siguiente pedido reintenta con otra URL, porque el navegador recuerda el `import()` fallido.
  - El CSS de cada componente viaja dentro de su JS (`emitCss: false`): un CSS aparte que falló no se vuelve a pedir.
  - Si falla el taller, se ofrece recargar la página: todavía no hay nada diseñado, y recargar es lo único que repara también los archivos compartidos.
  - El motor del PDF (pdfmake con Roboto, ≈ 760 KB gzip) se carga como dos scripts clásicos (`lib/report/pdf-loader.ts`) al abrir el Dictamen. Así no pasa por el empaquetador, cuyos ayudantes de CommonJS quedarían dentro de ese archivo y el taller tendría que bajarlo para arrancar. Un script que falló se vuelve a pedir con un elemento nuevo.
- **Gráficas: una grilla de ocho y «Ampliar»** (`TelemetryDrawer`, `ChartBoard`, `ChartCard`, `lib/chart-layout`): el pie del taller es una fila de estado (el botón «Gráficas», las lecturas en el cabezal y, abierto, el eje horizontal y «Descargar todas (ZIP)») y un cuerpo con las ocho tarjetas. Van en 4, 2 o 1 columnas según el ancho del panel (`chartColumns`): con ocho tarjetas, las filas siempre quedan parejas. «Ampliar» deja una sola tarjeta, la misma instancia y sin crear otro gráfico, en todo el cuerpo. Mientras tanto, la grilla toma el foco con un clic, así Esc vuelve a la grilla sin llegar al atajo del taller, que ignora los eventos ya prevenidos. Una lista abierta se cierra antes, porque `Select` detiene su Esc. Se reemplazó el modo de «una gráfica elegible» porque comparar magnitudes pedía abrirlas de a una. Con las ocho a la vista, la reproducción sigue a 60 cuadros por segundo porque mover el cabezal solo redibuja.
- **Gráfica personalizada (magnitudes y especificaciones)** (`ui/charts/magnitudes.js`, `ui/charts/chart-spec.js`): `MAGNITUDES` lista las 13 magnitudes del estado que se pueden graficar una contra otra, y solo lee valores ya calculados, sin física. Cada tarjeta es una especificación: `{ kind, xAxis }` para las siete fijas o `{ kind: "custom", custom: { y, x } }`. `chartSpecs(view)` arma las ocho a partir de un `ChartView` que vive en el taller y comparten el panel y las descargas. `plotAxes` decide qué se dibuja. Si X es t o s, avanza con el recorrido y lleva marcas A–F, tramos, incumplimientos y el cabezal en columna. Con cualquier otra X la curva puede ir y volver, así que no hay marcas, nada se atenúa, el cabezal es un punto sobre la curva (`chartHead`) y la interacción busca en x e y (`axis: "xy"`), porque con `parsing: false` Chart.js da los datos por ordenados en x.
- **Alto del panel de gráficas** (`ResizeHandle`, `lib/ui/resize`): el borde de arriba del pie es un separador (`role="separator"` con valor, el patrón «window splitter»). Se arrastra con el puntero capturado, se mueve con ↑ y ↓ (16 px, o 64 con Shift) y se restablece con Enter o doble clic. El alto va de 200 px al 65 % de la ventana, pero siempre le deja al lienzo 200 px además de las barras (`telemetryHeightLimits`). Se recuerda en `localStorage` (`coaster-certifier:graficas-alto`). Un valor roto, un almacenamiento bloqueado o una ventana más baja vuelven a un alto válido sin avisar. Por defecto mide 360 px, lo justo para la grilla 4 × 2 a 1440 × 900, o el 40 % de una ventana baja (`defaultTelemetryHeight`; a 1366 × 650 son 260 px y el lienzo conserva ~290). Restablecer olvida el alto elegido, así el de por defecto vuelve a seguir a la ventana. Con menos de 600 px de alto, el panel arranca cerrado (`chartsOpenByDefault`). Las tarjetas angostas usan una leyenda compacta con etiquetas cortas (`legendLabel`); el tooltip y las imágenes dicen el nombre completo.
- **Descargas de gráficas como se ven** (`chartImageJobs`, `ExporterDeps.chartView`): el ZIP de gráficas, el de «Todo» y «Descargar todas (ZIP)» dibujan las ocho especificaciones del panel, con su eje horizontal y la personalizada elegida, a 1600 × 900. El nombre de cada archivo sale de la especificación (`grafica-personalizada-speed-vs-height-…`). Lo que se descarga es lo que se estaba mirando.
- **Informe como documento** (`lib/report/`): `buildReport` arma un modelo (ficha, indicadores, secciones con párrafos, listas, tablas y figuras, texto con subíndices) que leen tres vistas: la hoja en pantalla (`ReportView.svelte`), el PDF (`pdf-definition.ts`) y la página web autónoma (`html.ts`), que también es lo que imprime «Imprimir…». Las figuras se dibujan en un lienzo fuera de la pantalla a 1600 × 900, así no dependen de la ventana.
- **Sistema de diseño**: los colores, tipos, espacios, radios y alturas de control son tokens (`src/styles/tokens.css`); los componentes no llevan colores sueltos salvo el arte (avatares, miniaturas, paleta de piel y pelo). Cada tipo de control existe una sola vez en `components/ui/` con su lógica pura en `lib/ui/`, y `tests/ui-architecture.test.js` impide que vuelvan los `<select>` nativos, los campos `type=number`, los glifos de texto y los colores hexadecimales. Las gráficas leen sus colores y su fuente de los mismos tokens (`ui/charts/chart-theme.js`).
- **Números con coma**: todo número que se muestra pasa por `formatNumber` (coma decimal y espacio de miles; `formatSigned` agrega el signo «−»), y todo campo lo lee con `parseDecimal`, que acepta coma o punto. Lo ilegible no cambia el diseño.
- **Escala real**: el tren, los pasajeros (cabeza de 0,23 m, 0,9 m del asiento a la coronilla), la vía, la estación (30 m al final de la zona de frenado) y la feria se dibujan con `camera.scale`, sin mínimos en píxeles. Solo las capas de información (franja de fuerza g, estela, pines) tienen tamaño fijo en pantalla, y rieles y larguero un piso de 1 px para que la vía no desaparezca en el teléfono. Si el tren mide menos de 12 px, un halo con flecha lo señala sin agrandarlo. El suelo dibujado queda 1 m bajo la vía: la vía a nivel apoya en zapatas y el andén queda a la altura del riel.
- **Una sola subida hasta A** (`physics/track/lift.js`): la geometría es de la librería, con cuatro piezas tangentes (embarque, empalme cóncavo del pie, rampa y empalme convexo de la cima, de radio `min(max(0,3/(1 − cos θ_A), 8), 50)` m: con caídas suaves no sobresale más de 0,3 m sobre A; con caídas empinadas manda el mínimo de 8 m, como en una subida real, y la cima sobresale de A para que los carros detrás de A no pierdan contacto en ella). La usan la física, para los carros que todavía no pasaron A (que sienten la curvatura de la cima), y el dibujo (`ui/renderer/lift.js` la guarda como polilínea): rieles, cadena, trinquetes, eslabones (a 2 m/s), soportes, casa de máquinas, despeje de los árboles, encuadre y carros.
- **Pose rígida para dibujar el tren** (`physics/dynamics/train-pose.js`): la física separa los carros una distancia d sobre la vía; el dibujo resuelve la pose rígida equivalente (los dos ejes de cada carro sobre el riel, barras de enganche de largo fijo entre articulaciones sobre el chasis) con raíces por secante y bisección. La diferencia con la física está acotada y medida (`MAX_POSE_DRIFT_M` = 10,7 cm en el anexo). En curvas más cerradas que el carro se usa la pose más próxima (siempre con valores válidos; en curvas mucho más cerradas que el carro un carro puede saltar de un cuadro al siguiente: 21 cm medidos en una curva convexa de 0,5 m de radio), y `carFitCheck` lo avisa en el Dictamen.
- **Controles del lienzo** (`components/ui/Popover.svelte`, `ViewMenu`, `HelpMenu`): las listas (`Select`), los menús (`ActionMenu`) y los paneles anclados usan la API `popover` del navegador a través de un solo `Popover` (`tests/ui-architecture.test.js` impide otro), que los coloca del lado que entra (`placePopover`, con volteo) y devuelve el foco al disparador solo si quedó en ningún lado. Se cierra también cuando el foco se va a otra parte: abierto, el taller no atiende sus atajos. «Vista» guarda sus capas en `localStorage` (`lib/view-layers`): un valor roto, ajeno o un almacenamiento bloqueado vuelven a los valores por defecto sin avisar, porque la vista no es un dato del diseño.
- **Flechas de fuerzas** (`ui/renderer/forces.js`): P, N y las tangenciales (rodadura, aire, lanzador, frenos de estación y de ajuste juntos, resorte con amortiguador) en pesos, desde el centro de la carrocería del carro delantero, y todas son las de ese carro: N es la suya (no la del más cargado) y las tangenciales, su parte, que la física informa por carro (`cars[i].forces`, en `dynamics/train.js`: suman las del tren). Se acotan a 6 pesos y se omiten por debajo de 0,02 (salvo P). La leyenda de «Vista» lee la misma lista, así que los colores coinciden.
- **Lectura sobre las manijas** (`lib/point-readout`, `lib/readout-placement`, `ReadoutCard`): cada manija lee en el punto que representa (su letra, el inicio o el fin de su zona, o la cima que define un radio) con los mismos renglones que la sonda. La tarjeta prueba cuatro esquinas alrededor de la manija y esquiva el menú del elemento y la etiqueta del valor; si ninguna entra, va arriba o abajo de la manija, corrida en horizontal, sin taparla (en un lienzo de menos de ≈ 160 px de alto, el último recurso puede taparla). Se pinta encima de los pines y del menú.
- **Recursos livianos**: Chart.js registra solo lo que usan las gráficas (líneas, escala lineal, leyenda y tooltip). El menú usa un logo WebP de 512 px y un video MP4 con póster en lugar del PNG de 2 MB y el GIF de 712 KB. `tests/assets.test.js` impide que lo que descarga el menú vuelva a pasar de 300 KB.
- **Recomendaciones verificadas**: las alternativas se calculan con la física del fallo (energía, curvatura, frenado) y luego se comprueban simulando el recorrido completo; nunca se ofrece una sin verificar. Cada escenario de referencia que falla recibe al menos una (prueba en `tests/engine.test.js`).
