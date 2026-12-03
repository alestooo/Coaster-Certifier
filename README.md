# Coaster-Certifier

**Certificador de montañas rusas**: simulador web con librería de física propia, pruebas de validación analítica, dictamen de aprobación o rechazo y ejecución *headless* con exportación a CSV.

Proyecto de Simulación · Física I (FUN-18) · Universidad CENFOTEC · 2026-C3 · **Grupo A**: Alejandro Soto Víquez, Dylan Josué Chaves Hernández y Minor Andrés Mora Vargas. Docente: Andrés Castro Núñez.

- **Aplicación desplegada:** https://coaster-certifier.vercel.app
- **Repositorio público:** https://github.com/alestooo/Coaster-Certifier

![Taller de diseño: el trazado del anexo aprobado, con manijas A–F sobre la vía, franja de fuerza g, la lectura v/g/N sobre la manija B, Vista y el botón (?) en el lienzo, la reproducción a los 11 s y el panel de gráficas con sus ocho tarjetas en dos filas y el recorrido completo (lo recorrido sólido, lo que falta tenue y el cabezal)](docs/img/taller.png)

| Correcciones verificadas sobre la vía | Edición por elementos |
| --- | --- |
| ![Loop circular rechazado: el panel «Problema» explica el incumplimiento y, con el puntero sobre una corrección verificada, la pista corregida se dibuja punteada en verde](docs/img/correcciones.png) | ![En el trazado del anexo, una colina agregada desde el menú del punto del loop, con su panel de x, altura y radio de la cresta](docs/img/edicion.png) |

| Tren y pasajeros | En el teléfono |
| --- | --- |
| ![Panel de pasajeros con avatares, peinados, masa y reacción](docs/img/pasajeros.png) | ![El loop elegido en un teléfono: la hoja inferior con x, altura, h_L y R, los controles de reproducción, zoom y ayuda por encima de la hoja, y debajo las acciones del punto](docs/img/telefono.png) |

| Guía: el modelo | Recorrido guiado |
| --- | --- |
| ![La pestaña «Modelo» de la Guía: tarjetas con texto y fórmula, y el diagrama de cuerpo libre del carro en una pendiente con P, N, f y F_aire](docs/img/guia.png) | ![El paso «Vista» del recorrido guiado: el panel Vista abierto y resaltado, y la tarjeta con «Paso 4 de 10», la X, los puntos, Atrás y Siguiente](docs/img/recorrido.png) |

---

## 1. Comandos

| Acción | Comando |
| --- | --- |
| Instalar dependencias | `npm install` |
| Ejecutar las pruebas (unitarias + validación analítica) | `npm test` |
| Pruebas con informe de cobertura de la librería | `npm run test:coverage` |
| Ejecución *headless* (escribe `output/certification.csv` y `output/certification.summary.json`) | `npm run headless` |
| *Headless* con otro escenario / paso / carpeta | `npm run headless -- --scenario valley --dt 0.005 --out salida` |
| *Headless* con una configuración propia en JSON | `npm run headless -- --config mi-trazado.json` |
| Listar los escenarios de referencia | `npm run headless -- --list` |
| Pruebas de extremo a extremo en Chrome (Playwright, usa el Chrome instalado) | `npm run e2e` · `npm run e2e:headed` |
| Servidor de desarrollo | `npm run dev` |
| Compilar para producción | `npm run build` |
| Verificación de tipos (Svelte + JSDoc) | `npm run check` |

Requiere Node.js ≥ 18.17. No usa ningún motor físico de terceros: toda la física está en `src/physics/`. La interfaz utiliza Svelte y Chart.js, además de lucide-svelte para iconografía. Ninguna de ellas se emplea como motor físico.

## 2. Estructura del repositorio

```
src/physics/                 ← LIBRERÍA DE FÍSICA (pura, determinista, sin DOM)
  index.js                   API pública (re-exporta todo lo documentado abajo)
  constants.js               g, límites del anexo, parámetros numéricos
  config.js                  DEFAULT_CONFIG, CONFIG_LIMITS, resolveConfig(), ConfigError
  scenarios.js               escenarios de referencia con dictamen esperado
  track/                     geometría: Hermite, loop en lágrima, plano inclinado, colina, buildTrack(), geometryAt(); lift.js: la subida del suelo hasta A y el riel completo (railGeometryAt)
  dynamics/                  kinematics.js (fórmulas elementales), forces.js, energy.js, booster.js, lift.js (potencia de la cadena), train.js (tren articulado), train-pose.js (pose rígida del tren, para dibujarlo)
  integration/               rk4.js, step.js (createInitialState, step) con localización de eventos
  evaluation/                criteria.js (incumplimientos), summary.js (extremos, tramos, puntos de la pista), verdict.js (dictamen), car-fit.js (radio mínimo para carros de 2,8 m)
  history.js                 timeIndex(): la muestra del historial en un instante (búsqueda binaria)
  export/csv.js              toCsv() — compartido por el script headless y la interfaz
  recommendations/           búsqueda verificada de alternativas que aprueban
  run.js                     runSimulation(): recorrido completo + dictamen
tests/                       vitest: analytical, track, config, engine, scenarios + ayudas de la interfaz (auditoría, manijas, cámara, sesión)
tests/e2e/                   Playwright: flujo completo del taller en Chrome
scripts/headless.js          ejecución sin interfaz → CSV + JSON + reporte en consola
src/ui/                      renderizado Canvas 2D (renderer/), gráficas Chart.js (charts/), exportación
src/lib/report/              informe: un modelo del documento (model, sections) que leen la hoja en pantalla, el PDF (pdfmake) y la página web; descargas y ZIP (exporter, bundle)
src/lib/playback*.ts         reproductor: recorre el historial auditado como un video (cabezal en s; stateAt interpola el estado)
src/components/, src/screens/, src/lib/, src/game/   interfaz Svelte 5 (consume la librería; nunca implementa ecuaciones)
docs/                        arquitectura y borrador de la entrega
```

La interfaz consume la librería; la librería no sabe que la interfaz existe. Si se borra `src/ui`, `src/components`, `src/screens` y `src/lib`, `npm test` y `npm run headless` siguen funcionando.

## 3. Modelo físico

Tren modelado como **partícula de masa m** (o, con `trainCars` > 1, como tren articulado de N carros: ver §8) sobre una **vía rígida en un plano vertical**, descrita por la coordenada de recorrido `s` (m), la inclinación de la tangente `θ(s)` (rad, positiva subiendo) y la curvatura con signo `κ(s) = dθ/ds` (1/m, positiva en valles y loops, negativa en crestas). Gravedad uniforme `g = 9,81 m/s²`. Unidades del SI en toda la librería.

**Segunda ley de Newton** en el sistema intrínseco (tangente, normal):

```
m·dv/dt = −m·g·sin θ − f − F_aire − F_freno − F_ajuste + F_lanzador + F_resorte + F_amortiguador   (tangencial)
N       = m·(g·cos θ + κ·v²)                                              (normal)
```

| Magnitud | Expresión | Función |
| --- | --- | --- |
| Fuerza g sobre los pasajeros (factor de carga, g) | `n = N / (m·g) = cos θ + κ·v²/g` | `loadFactor` |
| Fricción efectiva (rodadura; también aire si C_d·A = 0) | `f = μ·|N|`, opuesta al movimiento (estática cuando v = 0) | `frictionMagnitude`, `resistiveForce` |
| Resistencia del aire | `F = −sign(v)·½·ρ·C_d·A·v²` (ρ = 1,2 kg/m³, C_d·A = 0 por defecto); con un carro, en la zona de frenado se integra en forma cerrada con `dv/dt = −(a_f + μg + k·v²)` | `airDragForce` |
| Frenos en la recta final | desaceleración constante `a_f` entre E y F; `d_det = v_E²/(2·a_f)`, `t_f = v_E/a_f` | `brakingDistance`, `brakingTime` |
| Resorte de frenado | `F = −k·x`, `E_e = ½·k·x²`; amortiguador opcional `F = −c·v` | `springForce`, `damperForce`, `elasticEnergy` |
| Lanzador LSM | `F = min(m·a_máx, P/|v|)` hacia adelante dentro de su tramo (m·a_máx en reposo); trabajo ideal sobre plano sin pérdidas: fuerza constante hasta `v₁ = P/(m·a_máx)` y después `v³ = v₁³ + 3·(P/m)·Δs` | `boosterForce`, `boosterWork` |
| Frenos de ajuste | `F = −c·v` dentro de su tramo (corrientes parásitas; con el tren articulado, c por cada carro que está adentro); en plano sin fricción `v(s) = v₀ − (c/m)·s` (N carros adentro: `N·c/m`) | `calculateForces` |
| Subida por cadena | no forma parte del recorrido evaluado (t = 0 en A); largo `H/sin α`, tiempo `L/v_c`, potencia del motor `P = (m·g·sin α + μ·m·g·cos α + ½·ρ·C_d·A·v_c²)·v_c/η` | `liftMetrics` |
| Energías | `E_c = ½·m·v²`, `E_p = m·g·y`, `E_m = E_c + E_p + E_e`, `E_m(t) + E_dis(t) = E_m(0) + W_entrada(t)` | `calculateEnergies` |
| Energía disipada y de entrada | `dE_dis/dt = |f·v| + |F_freno·v| + |F_amort·v| + |F_aire·v| + |F_ajuste·v|`; `dW_entrada/dt = F_lanzador·v`, integradas junto con el movimiento | `step` |
| Contacto en la cima del loop | `N > 0 ⇔ v_C² > g·R` | `loopTopMinimumSpeed`, `evaluateState` |

**Geometría del trazado**

- Tramos entre nodos: polinomios cúbicos de **Hermite** y(x) con pendientes ajustadas para conectar tramos; existe continuidad de posición y tangente, pero no se garantiza continuidad de curvatura entre segmentos. La coordenada `s` se obtiene de una tabla de longitud de arco de 400 muestras por tramo.
- **Loop en lágrima**: familia con radio de curvatura `ρ(θ) = R_ref·(1 + c·cos θ)`. El usuario fija la altura `h_L` y el radio en la cima `R` (como en el anexo): `R_ref = h_L/2`, `c = 1 − 2R/h_L`, radio en la base `R_B = h_L − R`, longitud `2π·R_ref`, salida desplazada `π·c·R_ref`. Con `R = h_L/2` el loop es circular. Debe cumplirse `h_L ≥ 2R`.
- **Colina** de altura `h_c` y radio de curvatura en la cresta `ρ_c`: dos tramos de Hermite de semiancho `w = √(6·h_c·ρ_c)`, de modo que `ρ_c = w²/(6·h_c)` exactamente.
- **Plano inclinado**: recta de A al suelo (caso con solución cerrada, usado en las pruebas).
- **Subida por cadena** (`track/lift.js`): una sola vía del suelo hasta A con cuatro piezas tangentes entre sí: embarque horizontal de 15 m, empalme cóncavo del pie (R = 8 m), rampa recta con el ángulo de la cadena α y empalme de la cima, que llega a A con la tangente de la vía. El radio de la cima es el mayor que no deja sobresalir la subida más de 0,3 m sobre A, pero nunca menos de 8 m, como en una subida real: `R = min(max(0,3/(1 − cos θ_A), 8), 50)` m. Con caídas de más de 15,7° manda el mínimo y la cima sobresale de A `R·(1 − cos θ_A)`: 0,51 m en el anexo (θ_A = −20,6°), 1,4 m con 34° y 2,3 m con 45°. Así, los carros que todavía están detrás de A cruzan la cima sin perder contacto aunque la caída sea empinada (con 34°, hasta 3 carros llenos con el modelo estricto). Si los empalmes no entran bajo A, los dos se achican en la misma proporción; sin subida, es un andén horizontal a la altura de A. La física y el dibujo usan la misma geometría: los carros que todavía no pasaron A van por ella y, en la cima, sienten su curvatura convexa (`n = cos θ + κ·v²/g`, κ < 0).
- **Lanzador y frenos de ajuste**: rectas horizontales entre dos nodos; como los tramos de Hermite llegan horizontales a sus nodos, no hay quiebres. Sin subida por cadena (montaña rusa lanzada) el primer tramo puede ir en plano.
- Tras el último nodo: aproximación horizontal de 8 m y zona de frenado de longitud `d_f`.

**Método numérico**

- Integrador **Runge–Kutta 4** sobre el vector `[s, v, E_dis, W_lanzadores, W_cadena]` con paso ≤ `maxSubstep` (0,001 s por defecto, como propone el anexo) y ≤ 0,03·√(m/k) (≈ 0,5 % del período del resorte).
- **Localización de eventos por bisección** (35 iteraciones): puntos de retorno `v = 0`, entrada exacta a la zona de frenado, fin de la zona, retorno al inicio y los bordes de cada lanzador y frenos de ajuste (en los dos sentidos). El paso que llega a un borde se integra con la fuerza del lado donde está el tren. Con un carro, los frenos de estación se integran de forma cerrada (MRUA, o `dv/dt = −(a + k·v²)` con aire) desde la entrada exacta; con el tren articulado, con RK4 y los frenos sobre los carros que ya entraron (la entrada de cada carro es un evento).
- Los criterios se evalúan tras cada subpaso: el instante de un incumplimiento tiene error ≤ 1 ms.
- Funciones **puras y deterministas**: mismo estado + mismo `dt` ⇒ mismo resultado; nunca se modifica la entrada. No hay aleatoriedad.

**Criterios del dictamen** (`evaluateState`, `evaluateRun`)

| Código | Condición | Estado |
| --- | --- | --- |
| `contact` | N > 0 en toda la vía (modelo estricto) | `lost-contact` |
| `loop-contact` | N > 0 dentro del loop (con ruedas anti-levantamiento) | `lost-contact` |
| `max-load` | n ≤ n_máx (+5 g) | `rejected` |
| `launch` | aceleración dentro de un lanzador ≤ a_L (1,5 g, en «Reglas») | `rejected` |
| `trim` | desaceleración de unos frenos de ajuste ≤ 1 g | `rejected` |
| `min-load` | n ≥ n_mín (−1 g; solo con ruedas anti-levantamiento) | `rejected` |
| `compression` | x ≤ x_máx | `rejected` |
| `overrun` | detención antes del fin de la zona de frenado | `rejected` |
| `min-speed` | v > v_mín (0,5 m/s) en subida antes de E | `stalled` |
| `reverse` | el tren regresa a A y queda retenido | `stalled` |
| `timeout` | detención antes de t_máx (un resorte ideal rebota indefinidamente) | `timeout` |

Un trazado se **aprueba** únicamente si el tren termina detenido dentro de la estación sin ningún incumplimiento. Cada incumplimiento registra condición, instante (s), tramo, posición s (m), posición (x, y), valor con unidad y límite exigido. Con el tren articulado, tramo y posición son los del carro que lo produjo (el más cargado, el menos cargado o el de menor normal, según el criterio; el delantero en los demás), y el incumplimiento guarda cuál es (`car`).

## 4. API pública de la librería (`src/physics/index.js`)

Todas las funciones reciben y devuelven unidades del SI. Los objetos de entrada nunca se modifican.

### Inventario de exportaciones públicas adicionales

El punto de entrada `src/physics/index.js` también exporta los siguientes símbolos. Se incluyen para que la documentación abarque la superficie pública real de la librería (además de las funciones explicadas en las tablas siguientes):

| Exportación | Entrada | Resultado / unidad |
| --- | --- | --- |
| `CUSTOM_LIMITS` | No aplica | Límites de cantidad y separación de nodos personalizados (separación relativa sin unidad) |
| `MAP_IDS`, `BRAKE_MODES`, `CONTACT_MODELS` | No aplica | Listas de identificadores de trazados, modos de frenado y modelos de contacto (texto) |
| `ConfigError` | Mensaje y campo, según el uso interno | Tipo de error usado por la validación; expone datos de diagnóstico, no una magnitud física |
| `segmentPoint(segment, s)` | Segmento de vía y distancia local `s` (m) | Geometría evaluada en el segmento (posición m, inclinación rad, curvatura 1/m) |
| `loopExtent(loop)` | Objeto geométrico de loop | Extremos espaciales de la geometría (m) |
| `layoutNodes(config)` | Configuración de trazado | Nodos geométricos y disposición del recorrido (coordenadas m) |
| `compileElements(track, H)` | Elementos del trazado y altura inicial (m) | Nodos que usa el constructor; cada uno lleva el índice de su `element` |
| `legacyElements(config)` | Configuración sin `track` (`mapId` y parámetros, o `customPoints`) | Elementos equivalentes en metros (misma geometría que antes) |
| `validateElements(track)` | Lista de elementos | Lanza `ConfigError` (campo `track`) si el orden, las alturas, los loops o la cantidad no valen |
| `withElement(track, i, cambios)` / `copyElement(e)` | Elementos, índice y cambios / un elemento | Copia nueva con el elemento cambiado / copia profunda; nunca modifican la entrada |
| `mergeConfigPatch(config, patch)` | Configuración y cambios | Configuración nueva; si el cambio toca parámetros de geometría heredados (`LEGACY_TRACK_KEYS`) sin `track`, el trazado se vuelve a derivar de ellos (y se pierden las ediciones por elemento: para cambiar la geometría hay que pasar `track`) |
| `MAX_TRACK_ELEMENTS` | No aplica | Tope de elementos del trazado (40) |
| `DEFAULT_LIFT`, `LIFT_LIMITS`, `ZONE_LIMITS` | No aplica | Subida de los trazados predefinidos (36,5°, η = 0,8, v_c = 2 m/s) y rangos de la subida y de las zonas |
| `boosterForce(m, P, a_máx, v)` / `boosterWork(zona, m, v_entrada)` | kg, W, m/s², m/s | Empuje del lanzador (N) / trabajo ideal (J) y rapidez de salida (m/s) |
| `liftMetrics(config)` | Configuración | `{ length, time, power, energy }` de la subida (m, s, W, J), o `null` sin subida |
| `buildLift(track)` / `createLift({crest, dropAngle, lift})` | Trazado / A (m), θ_A (rad) y la subida de `start.lift` | `Lift`: `pieces` tangentes (embarque, pie, rampa, cima), `crestRadius`, `footRadius`, `length` (m), `rampAngle`, `dropAngle` (rad); `buildLift` la calcula una vez por trazado |
| `liftGeometryAt(lift, antes)` / `railGeometryAt(track, s, lift?)` | Subida y metros antes de A / trazado y s (m; negativa antes de A, mayor que el largo pasado F) | `{x, y, angle, curvature, section, kind, segmentIndex}` (m, rad, 1/m) del riel completo: la subida, la vía y la prolongación recta pasado F |
| `liftPolyline(lift, paso?)` / `liftHeightAt(lift, x)` | Subida y paso (m) / abscisa (m) | Puntos de la base a A, a ≤ 0,5 mm de los arcos / altura de la subida (m; 0 fuera de ella) |
| `trainPose(track, lift, s, {trainCars, carSpacing})` / `couplingLength(config)` | Trazado, subida, s del carro delantero (m), carros y separación (m) | Por carro: ejes sobre el riel, centro, ángulo de la cuerda, articulaciones, `distance` (m) y `forced` (curva más cerrada que el carro) / largo de la barra de enganche `d − 2·1,33` (m) |
| `tightestCurve(track)` / `carFitCheck(config)` | Trazado / configuración | La curva más exigente frente a su mínimo, subida incluida (`radius` y `limit` en m, `concave`, `distance`, `section`) / condición de diseño `car-radius` («Radio mínimo para carros de 2,8 m», aviso) |
| `timeIndex(history, t)` | Historial, instante (s) | Índice de la última muestra con `time ≤ t` (búsqueda binaria; 0 antes de la primera) |
| `estimateRide(config, run, supuestos?)` / `ESTIMATE_ASSUMPTIONS` | Configuración, corrida auditada y supuestos | Estimación de la operación (recorrido, tiempos y capacidad, fuerza g, energía, estructura) / supuestos editables con su valor por defecto y su rango |
| `readVariable(config, id)` / `writeVariable(config, id, valor)` | Configuración e identificador de un valor optimizable | Su valor / configuración nueva con el valor (redondeado) |
| `OBJECTIVES`, `ANNEX_RANGES`, `OPTIMIZATION_BUDGET` | No aplica | Objetivos del optimizador, rangos de la Tabla 2 del anexo y tope de simulaciones (300) |
| `GRAVITY`, `MAX_BRAKE_DECELERATION`, `DEFAULT_MAX_LOAD`, `DEFAULT_MIN_LOAD`, `DEFAULT_MIN_SPEED`, `DEFAULT_MAX_SUBSTEP` | No aplica | 9,81 m/s², 9,81 m/s² (1 g), 5 g, −1 g, 0,5 m/s y 0,001 s |
| `REST_SPEED_EPSILON`, `REST_ACCELERATION_EPSILON`, `SPRING_REST_SPEED`, `SPRING_REST_EXCURSION`, `TURNING_POINT_ITERATIONS`, `APPROACH_LENGTH`, `ARC_LENGTH_SAMPLES`, `DRAW_DIVISIONS` | No aplica | Umbrales de reposo (m/s, m/s²; sobre el resorte, 0,01 m/s y 5 mm de recorrido pendiente), iteraciones de bisección (35), recta de llegada (8 m), muestras de longitud de arco por tramo (400) y divisiones del dibujo |
| `LIFT_LEAD_IN_M`, `LIFT_FOOT_RADIUS_M`, `LIFT_MAX_CREST_RISE_M`, `LIFT_MIN_CREST_RADIUS_M`, `LIFT_MAX_CREST_RADIUS_M` | No aplica | Embarque (15 m), radio del pie (8 m), lo más que la cima sobresale de A con caídas suaves (0,3 m), y radios mínimo (8 m) y máximo (50 m) de la cima |
| `CAR_LENGTH_M`, `CAR_BOGIE_SPACING_M`, `CAR_HINGE_OFFSET_M`, `CAR_ROOF_LENGTH_M`, `CAR_BODY_BOTTOM_M`, `CAR_BODY_TOP_M` | No aplica | Carro de 2,8 m: ejes a 1,73 m, articulaciones a 1,33 m del centro, techo de 2 m, carrocería de 0,37 m a 1,1 m sobre el chasis |
| `MIN_COUPLING_GAP_M`, `MIN_CAR_SPACING_M`, `MIN_CONCAVE_CAR_RADIUS_M`, `MIN_CONVEX_CAR_RADIUS_M`, `MAX_POSE_DRIFT_M` | No aplica | Hueco mínimo del enganche (0,45 m), separación mínima entre carros (3,25 m), radios mínimos para el carro en curvas cóncavas (3 m) y convexas (1,25 m), y la diferencia máxima medida entre la pose dibujada y la física (0,107 m) |
| `makeState(...)` | Valores de estado procesados por el integrador | Objeto de estado de simulación (tiempo s, distancia m, rapidez m/s y magnitudes derivadas SI) |
| `CRITERIA` | No aplica | Catálogo de criterios y códigos de incumplimiento (identificadores) |
| `CSV_COLUMNS` | No aplica | Descriptores de columnas de exportación y unidades asociadas |
| `candidateList(config, ...)` | Configuración y datos para generar candidatos | Lista de configuraciones propuestas para reevaluación (parámetros SI) |
| `changesBetween(a, b)` | Dos configuraciones | Diferencias de parámetros entre configuraciones y sus valores |
| `RECOMMENDATION_FIELDS` | No aplica | Metadatos de parámetros susceptibles de ajuste |

**Nota de rigor:** Los nombres y exportaciones anteriores fueron cotejados con `src/physics/index.js`. Para firmas auxiliares con argumentos opcionales, prevalece el código fuente; el punto de entrada es la referencia para identificar la API efectivamente pública.

### Configuración

| Función / constante | Recibe | Devuelve |
| --- | --- | --- |
| `DEFAULT_CONFIG` | — | configuración por defecto (congelada) |
| `CONFIG_LIMITS` | — | rangos `[mín, máx]` de cada parámetro numérico |
| `resolveConfig(input?)` | objeto parcial con cualquier subconjunto de parámetros | configuración completa y validada; lanza `ConfigError` (con `.field`) si algo es inválido |
| `assertLoopShape(h_L, R)` | altura del loop (m), radio en la cima (m) | lanza `ConfigError` si `h_L < 2R` o la forma es demasiado extrema |

Parámetros (`SimulationConfig`): `mass` (kg), `gravity` (m/s²), `initialHeight` H (m), `initialSpeed` v₀ (m/s), `trackWidth` W (m), `mapId` (`incline`·`slope`·`valley`·`loop`·`reference`·`custom`), `loopHeight` h_L (m), `loopTopRadius` R (m), `hillHeight` h_c (m), `hillCrestRadius` ρ_c (m), `friction` μ, `brakeMode` (`station`·`spring`), `brakingLength` d_f (m), `brakeDeceleration` a_f (m/s²), `springConstant` k (N/m), `springDamping` c (N·s/m), `maxCompression` x_máx (m), `contactModel` (`strict`·`safety-wheels`), `trainCars` (1–12; 1 = partícula), `carSpacing` d (3,25–6 m, de centro a centro), `maxLoad` n_máx (g), `minLoad` n_mín (g), `minSpeed` v_mín (m/s), `maxTime` (s), `timeStep` dt (s), `maxSubstep` Δt (s), `track` (lista de elementos en metros, ver abajo), `customPoints` (heredado: `{x, y}` relativos 0–1, `loopHeight`, `loopTopRadius` en m).

**Geometría por elementos (`track`).** El trazado es una lista de elementos en metros, en orden de avance, y es la única fuente de la geometría:

| Elemento | Campos | Qué es |
|---|---|---|
| `{ type: "start", lift? }` | `lift: { angle, efficiency, chainSpeed }` (rad, 0–1, m/s) | A, en x = 0 y altura `initialHeight`. Sin `lift` no hay subida por cadena (montaña rusa lanzada) |
| `{ type: "point", x, y, loop?, line? }` | `loop: { height, topRadius }` | Nodo libre a cualquier altura; puede anclar un loop. `line: true` hace recto el tramo que llega a él |
| `{ type: "hill", x, height, crestRadius }` | — | Colina con su cresta en x y ρ_c exacto |
| `{ type: "booster", x, y, length, power, maxAcceleration }` | W, m/s² | Lanzador LSM sobre una recta horizontal de `length` m desde x, a la altura y |
| `{ type: "trim", x, y, length, damping }` | N·s/m | Frenos de ajuste por corrientes parásitas sobre una recta horizontal |
| `{ type: "end", x, line? }` | — | Fin de la parte libre; E está 8 m después |

Si la configuración no trae `track`, se traduce de `mapId` con sus parámetros (o de `customPoints`) con las mismas fórmulas de siempre, así los escenarios y los JSON anteriores dan el mismo resultado. Si lo trae, `trackWidth` pasa a ser la x de `end`, y los parámetros de loop, colina y puntos quedan sin efecto geométrico. Hay como máximo 40 elementos.

### Trazado

| Función | Recibe | Devuelve |
| --- | --- | --- |
| `buildTrack(config)` | configuración (parcial o completa) | `Track`: `segments`, `sections` (nombre, inicio y fin en m, y `element`: índice del elemento al que pertenece el tramo, o `null` en la llegada y el frenado), `markers` (puntos críticos A–F con `distance` en m), `totalLength`, `brakeStart`, `stationStart` (m), `points` para dibujar, `loops`, `maxHeight` |
| `geometryAt(track, s)` | trazado, coordenada s (m) | `{x, y}` (m), `angle` θ (rad), `curvature` κ (1/m), `section`, `kind` |
| `createLoop({x, y, height, topRadius})` / `loopPoint(loop, s)` | base (m), h_L (m), R (m) / distancia local (m) | loop (`reference`, `shape`, `bottomRadius`, `length`, `exitX`) / punto con θ y κ |
| `hermitePoint(a, b, u, slope)` | nodos (m), parámetro 0–1, pendiente inicial | `{x, y, angle, curvature}` |
| `hillHalfWidth(h_c, ρ_c)` | m, m | semiancho w (m) |

### Dinámica y energía (`dynamics/`)

| Función | Recibe | Devuelve |
| --- | --- | --- |
| `calculateForces(track, config, s, v)` | trazado, configuración resuelta, s (m), v (m/s) | `normal`, `friction`, `brake`, `spring`, `damper`, `gravity` (componente tangencial), `tangential` (N); `acceleration` a_t, `normalAcceleration` a_n (m/s²); `load` n (g); `compression` (m); `geometry` |
| `calculateEnergies(config, v, y, x, E_dis)` | configuración, rapidez (m/s), altura (m), compresión (m), disipada (J) | `kinetic`, `gravitational`, `elastic`, `mechanical`, `dissipated`, `initial`, `balanceError` (J) |
| `initialEnergy(config)` | configuración | `m·g·H + ½·m·v₀²` (J) |
| `normalForce(m, g, θ, κ, v)` | kg, m/s², rad, 1/m, m/s | N (N) |
| `loadFactor(N, m, g)` | N, kg, m/s² | n (g) |
| `normalAcceleration(v, κ)` / `tangentialAcceleration(F_t, m)` | m/s, 1/m / N, kg | m/s² |
| `gravityTangential(m, g, θ)` | kg, m/s², rad | −m·g·sin θ (N) |
| `frictionMagnitude(μ, N)` / `resistiveForce(v, F_motriz, límite)` | —, N / m/s, N, N | N (con signo en el segundo caso) |
| `springForce(k, x)` / `damperForce(c, v, x)` | N/m, m / N·s/m, m/s, m | N |
| `kineticEnergy(m, v)` / `potentialEnergy(m, g, h)` / `elasticEnergy(k, x)` | SI | J |
| `brakingDistance(v, a)` / `brakingTime(v, a)` | m/s, m/s² | m / s |
| `loopTopMinimumSpeed(g, R)` / `frictionlessSpeed(g, H, y, v₀)` | m/s², m / m/s², m, m, m/s | m/s |

### Integración (`integration/`)

| Función | Recibe | Devuelve |
| --- | --- | --- |
| `createInitialState(config)` | configuración | `SimulationState` en A: t = 0, s = 0, v = v₀, E_dis = 0 |
| `step(state, config, dt?)` | estado, configuración, intervalo (s; por defecto `timeStep`) | **nuevo** estado tras `dt` (o antes si la simulación termina); si `status ≠ "running"` devuelve el mismo estado |
| `rk4(f, y, dt)` | derivada, vector, paso | vector nuevo |

`SimulationState`: `time` (s), `distance` s (m), `velocity` (m/s, con signo), `speed` (m/s), `position {x, y}` (m), `angle` (rad), `curvature` (1/m), `section`, `kind`, `status`, `events[]`, `springCompression` (m), `load` (g), `tangentialAcceleration` y `normalAcceleration` (m/s²), `forces {normal, tangential, friction, brake, spring, damper, gravity}` (N), `energies {kinetic, gravitational, elastic, mechanical, dissipated, initial, balanceError}` (J).

### Evaluación y dictamen (`evaluation/`)

| Función | Recibe | Devuelve |
| --- | --- | --- |
| `evaluateState(state, config, track)` | estado, configuración, trazado | `null` si cumple; si no, `{status, event}` con el incumplimiento |
| `evaluateRun(history, config)` | historial de estados, configuración | `Verdict`: `approved`, `status`, `violations[]`, `designChecks[]`, `summary`, `reasons[]` |
| `summarizeRun(history, config, track)` | historial, configuración, trazado | extremos (rapidez, carga, normal, aceleraciones, error de balance), `braking` (v_E, d_det, t_f, fuerza, impulso, energía), `sections[]`, `criticalPoints[]` (A–F con t, v, n, N, y) |
| `checkDesignConditions(config)` | configuración | condiciones necesarias del anexo por conservación de la energía: `H + v₀²/2g ≥ h_L + R/2`, `H + v₀²/2g > h_c`, `v_E² ≤ 2·a_f·d_f`, `a_f ≤ 1 g` |
| `interpolateAtDistance(history, s)` | historial, s (m) | `{time, speed, load, normal, height}` interpolados |

### Ejecución, exportación, escenarios y recomendaciones

| Función | Recibe | Devuelve |
| --- | --- | --- |
| `runSimulation(config, {timeStep?, onStep?})` | configuración | `{config, track, history, final, verdict}` del recorrido completo |
| `toCsv(history, {separator?, precision?})` | historial | texto CSV con encabezado (columnas en §6) |
| `SCENARIOS` / `findScenario(id)` | — / identificador | escenarios de referencia con configuración y dictamen esperado |
| `recommendationSearch(config, {target?, maxTested?})` | configuración que falló | generador que reporta progreso y devuelve hasta tres configuraciones cercanas **verificadas por simulación** que aprueban |
| `optimizeDesign(config, {objective, variables, annexRanges?, budget?})` | configuración, objetivo (`maxLoad`, `margin`, `height`, `length`) y valores que se pueden cambiar | generador que reporta progreso y devuelve el diseño mejorado **verificado a dt 0,01 s**, sus cambios, la mejora y qué la limita (ver §7) |
| `defaultVariables(config, run, objective)` / `optimizationVariables(config, {annexRanges?})` | configuración, corrida, objetivo | los valores por defecto (los del elemento crítico más H) / todos los que se pueden cambiar, con su rango |
| `explainFailure(state, config)` | estado final, configuración | título y explicación en lenguaje natural del incumplimiento |

### Correspondencia con el diseño del Avance 1

| Planificada | Implementada |
| --- | --- |
| InicializarEstado | `createInitialState` |
| ObtenerGeometriaPista | `buildTrack` + `geometryAt` |
| CalcularAceleracionTangencial / CalcularAceleracionNormal / CalcularFuerzaCentripeta | `tangentialAcceleration`, `normalAcceleration`, `calculateForces` |
| CalcularFuerzaNormal / VerificarContactoLoop / CalcularFuerzaG | `normalForce`, `evaluateState` (criterios `contact`, `loop-contact`), `loadFactor` |
| CalcularVelocidad / AvanzarEstado | `rk4`, `step` |
| CalcularEnergiaPotencial / Cinetica / Elastica / Mecanica | `potentialEnergy`, `kineticEnergy`, `elasticEnergy`, `calculateEnergies` |
| CalcularFuerzaFriccion / AcumularPerdidasFriccion / VerificarBalanceEnergetico | `frictionMagnitude`, integración de `E_dis` en `step`, `energies.balanceError` |
| CalcularCompresionResorte / CalcularFuerzaResorte / EvaluarFrenado | `calculateForces` (`compression`, `spring`), `summarizeRun().braking`, criterios `overrun`/`compression` |
| EvaluarRecorrido | `evaluateRun` |

## 5. Pruebas de validación

`npm test` ejecuta las pruebas automáticas (vitest; el resumen al final dice cuántas son en la versión entregada). Las de **validación analítica** comparan el motor con soluciones cerradas:

| Escenario | Solución cerrada | Tolerancia declarada y justificación |
| --- | --- | --- |
| Plano inclinado sin fricción | `s = ½·g·sin α·t²`, `v = g·sin α·t`, `t_bajada = √(2L/(g·sin α))`, `v_final = √(2gH)` | 1e-8 en s y v (RK4 es exacto con aceleración constante); 1e-3 s en el tiempo de llegada (interpolación entre muestras de 10 ms) |
| Plano inclinado con fricción | `a = g·(sin α − μ·cos α)`, `E_dis = μ·m·g·cos α·s` | 1e-8 y 1e-6 J (idem) |
| Conservación de la energía (μ = 0) | `E_m(t) = E_m(0)` en valle, colina y loop | 1e-4 relativo (tabla de longitud de arco interpolada linealmente); el anexo exige 1 % |
| Balance con fricción (μ > 0) | `E_m + E_dis = E_m(0)`; `E_dis` no decreciente | 1e-4 relativo |
| Frenos de estación | `v_E = √(2gH)`, `d_det = v_E²/(2a_f)`, `t_f = v_E/a_f`, `Q = ½·m·v_E²` | 1e-3 (entrada localizada por bisección; MRUA cerrada) |
| Resorte ideal | `x_máx = √(2mgH/k)`, `E_e = mgH`, `t_compresión = (π/2)·√(m/k)`, rebote | 1e-3 m, 1e-2 s |
| Cima del loop | caso límite `H = 2,5R` ⇒ `N = 0` rechazado; `H = 2,5R(1+ε)` ⇒ `N_C = 5ε·mg`; `N = m(v²/R − g)` | 1 % |
| Base del loop y cresta | `n_B = 1 + v_B²/(g·R_B)`, `n_D = 1 − v_D²/(g·ρ_c)` con `v_D² = 2g(H − h_c)` | 1 % |
| Independencia de la masa | v(t) idéntica para 500 y 5000 kg; E_dis escala ×10 | 1e-9 |
| Convergencia | subpaso 1 ms frente a 0,25 ms | 1e-5 relativo en v |
| Tabla 5 del anexo | loop circular H = 30 m, v₀ = 2 m/s, h_L = 21,5 m ⇒ 6,6 g en la base | 0,1 g |
| Aire en una pendiente (μ = 0) | `v²(s) = v_t² + (v₀² − v_t²)·e^(−2k·s)`, `v_t² = g·sin θ/k`, `k = ρ·C_d·A/(2m)` | 1e-4 relativo |
| Aire en un plano (μ = 0) | `v(s) = v₀·e^(−k·s)` | 1e-4 relativo |
| Frenos de estación con aire | detención en `ln(1 + k·v_E²/a_f)/(2k)` desde E | 1e-4 relativo |
| Lanzador LSM en un plano | fuerza constante hasta `v₁ = P/(m·a_máx)`, después `v³ = v₁³ + 3·(P/m)·Δs`; `E_m + E_dis − E₀ − W_entrada = 0` | 1e-4 relativo; balance < 1e-3 J por kJ |
| Frenos de ajuste en un plano (μ = 0) | `v(s) = v₀ − (c/m)·s` | 1e-6 m/s |
| Subida por cadena | `L = H/sin α`, `t = L/v_c`, `P = (m·g·sin α + μ·m·g·cos α)·v_c/η` | 1e-9 |
| Tren articulado | con 1 carro la corrida es idéntica a la partícula, estado por estado; con 2 la fuerza g máxima difiere < 5 %; un carro detrás de A, en la cima de la subida, siente su curvatura: `n = cos θ + κ·v²/g` con κ < 0; las fuerzas tangenciales de cada carro suman las del tren (el lanzador y los frenos solo en los carros de su zona, el resorte en el delantero, la rodadura según la normal de cada uno) | exacto / 5 % / 1e-9 |
| Subida con empalmes | en cada trazado de ejemplo, llega a A con la tangente de la vía y sin quiebres, su cima tiene al menos 8 m de radio y sobresale de A `R_cima·(1 − cos θ_A)`, y no baja del suelo; en el anexo, `R_cima` = 8 m y sobresale 0,51 m; con caídas de −10° y −2°, la cima más amplia que sobresale 0,3 m (19,7 m y el tope de 50 m); con −34°, −45° y −80°, 8 m; curvatura `−1/R_cima` en la cima y `+1/R_pie` en el pie | 1e-9 |
| Pose rígida del tren | en cada trazado de ejemplo, cada 1 m, con 6 carros a 3,25 m y 12 a 6 m: ejes sobre el riel a 1,73 m, barras de largo `d − 2,67 m` y carrocerías que no se solapan; diferencia con la separación sobre la vía ≤ 10,7 cm; continua en curvas más cerradas que el carro | 1 mm |

Además, `npm run e2e` recorre la aplicación compilada en Chrome: menú → taller con el anexo aprobado, edición por elementos sobre la pista (puntos y crestas en 2D, E que solo mueve la recta final, agregar y borrar con deshacer), franja de fuerza g y pin del loop circular con su panel «Problema» y correcciones verificadas (verlas con el puntero, el teclado o un toque, aplicarlas con un clic, Enter o un segundo toque, «‹ Dictamen», el aviso «Deshacer» que se va si el diseño cambia y a los 8 s, reintento si no se descargan, encuadre por encima de la hoja del teléfono), reproducción como un video (desde cualquier punto, con el teclado y el espacio, saltar al final sin perder el foco y «Repetir»), gráficas con el recorrido completo (lo recorrido sólido y lo que falta tenue, comprobado en los píxeles) y lecturas en el cabezal a ≤ 10 Hz, el panel de gráficas (ocho tarjetas en filas parejas de 4, 2 o 1 columnas, la personalizada con cualquier par de magnitudes, «Ampliar» con «Volver» y Esc —también con un panel lateral o una lista abierta—, el alto arrastrando el borde o con el teclado, que se recuerda y no pasa del 65 % de la ventana, y «Descargar todas (ZIP)» con lo que se ve), lanzador y frenos de ajuste, subida por cadena, estimación, optimizador (su tarjeta se aplica con un clic y se deshace desde el aviso; cerrar el panel en plena búsqueda y volver muestra el resultado con «Ya optimizado con estos valores», también al deshacer hacia el diseño optimizado), deshacer hacia un diseño ya auditado (su dictamen al instante, aunque el worker de auditoría esté ocupado), recorrido guiado (primera visita; diez pasos que arman su escena —el punto con su menú, la Vista que sigue abierta aunque se toque la tarjeta, las gráficas, cada panel— y al cerrar devuelven el taller como estaba, también con un problema abierto; en el teléfono la tarjeta no tapa la hoja), la Guía con «Modelo» en tarjetas, los créditos, «Vista» (capas que se recuerdan, leyendas, cierre con Esc, con un clic afuera, con el teclado y al salir con Tab, que devuelve los atajos), el botón (?) con sus cuatro opciones, la lectura sobre las manijas (con el mouse y con el teclado, sin tapar la manija ni el menú, encima de un pin, oculta mientras se arrastra o se audita), menú vertical del punto que no tapa otras manijas, pasajeros y tren de varios carros (cinco pasajeros piden dos carros; con seis carros, «Llenar» sienta a 24 y el informe lo dice; un asiento libre sienta pasajeros hasta él), el informe en pantalla y sus descargas (PDF de varias páginas, página web, impresión del documento, ZIP con todo, gráficas a 1600 × 900 en cualquier ventana, avisos y «Reintentar» sin red), carga bajo demanda (también con descargas fallidas) y teléfono. Una prueba de equivalencia (24 casos capturados antes del modelo por elementos, a 1e-9) garantiza que las configuraciones viejas dan lo mismo. Y en la librería: pureza (el estado de entrada congelado no se modifica), determinismo (dos ejecuciones idénticas), geometría (longitud `2π·R_ref`, altura `h_L`, radios en cima y base, continuidad de posición y ángulo en cada unión, `ρ_c = w²/(6h_c)`), validación de configuración (todos los rangos, enumerados, forma del loop, puntos personalizados), criterios (cada código de incumplimiento con su registro completo), dictamen, radio mínimo para carros de 2,8 m (cóncavo y convexo, también en la subida), estado interpolado de la reproducción (la distancia difiere < 1 cm de la simulada; consultar no recorre el historial), CSV, recomendaciones, optimizador (mejora verificada a dt 0,01 s, valores por defecto, rangos del anexo, presupuesto, factibilidad desde un diseño rechazado, qué limita), la clave canónica de un diseño y los resultados guardados (auditoría, correcciones y optimizador reconocen el mismo diseño con las claves en otro orden; una auditoría que llega tarde no pisa al último diseño pedido; cerrar el optimizador sin Worker detiene la búsqueda) y los 12 escenarios de referencia con su dictamen esperado.

La cobertura puede medirse mediante `npm run test:coverage`; su porcentaje debe tomarse del informe generado en la versión del código que se entregue.

## 6. Ejecución headless y CSV

`npm run headless` simula el escenario `certification` (trazado del anexo) con paso de reporte de 10 ms, imprime el dictamen, los puntos de la pista (A–F y los puntos comunes), los extremos y las condiciones de diseño, y escribe:

- `output/certification.csv` — una fila por estado con las columnas `t_s, s_m, x_m, y_m, v_mps, rapidez_mps, theta_rad, kappa_1pm, a_t_mps2, a_n_mps2, N_N, carga_g, friccion_N, resorte_N, amortiguador_N, freno_N, compresion_m, E_cinetica_J, E_potencial_J, E_elastica_J, E_mecanica_J, E_disipada_J, error_balance_J, tramo, estado`, y al final `aire_N, lanzador_N, frenos_ajuste_N, E_entrada_J` (sufijo = unidad). Las columnas nuevas van al final: las 25 anteriores no cambian. Con el tren articulado, la posición (`s_m`, `x_m`, `y_m`, `theta_rad`, `kappa_1pm`) es la del carro delantero, `E_potencial_J` usa la altura del centro de masa, `carga_g` es la del carro más cargado y `N_N` su normal para todo el tren (N = n·m·g), y `E_entrada_J` suma lanzadores y cadena.
- `output/certification.summary.json` — configuración resuelta, dictamen completo, tramos y marcadores.

El código de salida es 0 si el trazado aprueba, 2 si se rechaza y 1 ante una configuración inválida. La interfaz exporta exactamente el mismo CSV desde el dictamen: «Descargar → Datos de cada instante (CSV)».

## 7. Interfaz

La app es un **taller de una sola pantalla**: del menú se entra directo al trazado del anexo, ya auditado.

0. **Recorrido guiado.** La primera vez que se abre el taller, diez pasos muestran cada parte y la arman antes de resaltarla: la pista, editar (elige un punto y abre su menú y su panel), reproducir, Vista (abierta), las gráficas, el dictamen y sus correcciones, optimizar, la estimación, los pasajeros y carros, y la Ayuda. La tarjeta dice «Paso n de N» y tiene una X, los puntos de avance, Atrás y Siguiente; ← y → navegan, Esc cierra y el foco queda en la tarjeta. Al empezar, un problema abierto se cierra; al terminar, el taller vuelve a como estaba: el panel, el punto elegido, las gráficas, el instante y el encuadre. Se vuelve a abrir desde el botón (?) de la pista, en «Recorrido guiado».
1. **Diseño sobre la pista, por elementos.** Todo trazado (el del anexo, los demás del selector o uno armado desde cero) es una lista de elementos que se editan directamente en el lienzo, a escala real y con la cámara congelada mientras dura el gesto:

   | Manija | Movimiento | Qué cambia |
   |---|---|---|
   | A | vertical | H |
   | Flecha en A | a lo largo de la tangente | v₀ |
   | Punto (B en el del loop) | libre, en 2D | x y altura del punto |
   | C | vertical | h_L de su loop |
   | Círculo osculador | horizontal | R de su loop |
   | Cresta D | libre, en 2D | x y altura de la colina |
   | Pie de la colina | horizontal | ρ_c |
   | Inicio de un lanzador o de frenos de ajuste (cuadrado) | libre, en 2D | x y altura de la recta |
   | Fin de un lanzador o de frenos de ajuste | horizontal | su largo |
   | E | horizontal | solo el largo de la recta final: el resto del trazado queda igual |
   | F | horizontal | d_f |

   - **Agregar y quitar:** doble clic sobre la vía agrega un punto. Al tocar un elemento aparece a su costado un menú vertical (sin tapar el elemento ni su loop) para agregar a su lado un punto, una colina, un lanzador o unos frenos de ajuste, poner o quitar su loop, o borrarlo. A y E no se borran. No hay límite de 9 puntos ni de 3 loops: el tope es de 40 elementos. Una colina nueva se achica si hace falta para entrar en el hueco.
   - **Límites:** si la geometría no se puede construir, la manija se detiene en el último valor válido y explica por qué (p. ej. «La colina no cabe: con esa forma cada ladera mide 106,2 m y hasta su vecino hay 104,2 m»). Mientras se arrastra, una etiqueta muestra el valor.
   - **Deshacer:** cada gesto, y cada clic del menú del elemento, es un paso.
   - **Todo punto tiene nombre, en cualquier trazado:** las letras del anexo marcan los puntos críticos (A inicio, B y C el loop, D la cresta, E y F el frenado) y cada punto común lleva su número de elemento (P2, P4…, el mismo de «Punto 2 de 5»). No hay excepciones entre los trazados del selector y uno armado desde cero: cada punto tiene su insignia, su línea en las gráficas y su fila en la tabla del informe (v, n y N en ese punto). «Puntos de la pista», en «Vista», explica cada letra y los puntos comunes, con lo que el trazado no tiene («este trazado no tiene loop»).
   - **Lectura sobre las manijas:** con el cursor encima de una manija, o con el foco del teclado, una tarjeta dice la letra y el nombre del punto («C · Cima del loop», «Lanzador 1 · entrada») con s, t, v, fuerza g y N ahí. Se coloca alrededor de la manija sin taparla ni tapar el menú del elemento o la etiqueta del valor, y se oculta mientras se arrastra, se escribe, se reproduce o se audita. Más allá de donde se cortó la simulación, dice lo mismo que la lectura sobre la vía.
   - **Teclado:** Tab elige una manija. Las flechas mueven los puntos y las crestas 1 m, y las manijas de un eje un paso (Shift = ×10). Supr borra el elemento. En A, v₀ y F, Enter o doble clic permite escribir el valor. La lista completa está en «Atajos de teclado», en el botón (?).

   El trazado «Personalizado» del selector es solo un punto de partida más: se edita igual que los demás.
2. **Auditoría en vivo, sobre la vía.** Cada cambio se simula completo en un Web Worker y la píldora de la barra muestra el dictamen en una palabra, «Aprobado» o «Rechazado» (en el teléfono, solo su ícono y su color); el motivo de un rechazo aparece en un aviso con «Ver problema». El resultado se dibuja en la propia pista:
   - **Franja de fuerza g:** cada tramo se tiñe con lo que sienten los pasajeros. Se apaga desde «Vista», donde están sus colores.

     | Color | Leyenda | Umbral (al pasar el puntero) |
     |---|---|---|
     | verde | cómoda | entre 0,2 g y el 90 % del límite |
     | ámbar | cerca del límite | ≥ 90 % del límite |
     | rojo | fuera del límite | > n_máx, o ≤ 0 g (siempre apoyado) / < n_mín (ruedas) |
     | azul | casi sin peso | < 0,2 g |

   - **Pin en cada incumplimiento:** al tocarlo (o al elegir el problema en el Dictamen, que deja «‹ Dictamen» para volver) se abre el panel «Problema»: qué pasa, «Por qué pasa» y hasta tres **correcciones verificadas** (cada una se comprueba simulando el recorrido completo). Con varios carros, el pin está donde estaba el carro que incumplió, y el Dictamen y el informe lo nombran («en Subida (carro 6)»).
     - Cada corrección es una tarjeta con los valores que cambia, con los decimales de su campo. Con el puntero encima (o el foco del teclado) la pista corregida se dibuja punteada en verde; si no se ve entera, la vista la encuadra. Un clic (o Enter) la aplica.
     - En el teléfono, el primer toque la muestra («Tocá de nuevo para aplicar») y el segundo la aplica.
     - Al aplicar, un aviso «Corrección aplicada» dice qué cambió y ofrece «Deshacer» mientras el diseño no cambie; se va solo a los 8 s (una línea abajo muestra cuánto le queda).
   - **Avisos:** todos con el mismo aviso, compacto y al costado como una notificación (arriba a la derecha del lienzo, debajo de «Vista», o del medidor de fuerza g si está prendido; en el informe, abajo a la derecha): lo aplicado, un rechazo, una descarga en curso, lista o fallida (con «Reintentar»). En el teléfono el aviso es una sola fila junto a «Vista», en la franja de arriba que el encuadre deja sin pista.
   - **Lectura al pasar el cursor por la vía:** muestra s, t, v, fuerza g y fuerza normal en ese punto.

   **Deshacer / Rehacer** (Ctrl+Z / Ctrl+Shift+Z; ⌘ en Mac, también en sus tooltips) agrupa cada gesto en un solo paso. Volver a un diseño ya auditado (deshacer, rehacer o volver a un trazado) muestra su dictamen al instante, sin simular: se recuerdan los últimos 12.
3. **Paneles a pedido**, uno a la vez, que se cierran con Esc:
   - *Elemento*: un clic en un punto, un loop, una colina o la recta final, sobre su manija o sobre su tramo de vía (arrastrar una manija la mueve sin abrir nada; el temblor de menos de 4 px, o de 10 px con el dedo, cuenta como clic). El panel («Loop», «Colina», «Punto N de M», «Recta final») muestra su lectura del dictamen y sus valores (x, altura, h_L y R, o h_c y ρ_c, o la x de E), cada uno con un slider y un campo que acepta coma decimal. La cámara no se mueve, salvo que la hoja del panel tape el elemento (en el teléfono).
   - *Salida* y *Frenado*: un clic en la caída inicial (o el primer tramo, si es plano) o en la zona de frenado. La cámara encuadra esa parte y el panel muestra H, v₀, μ y el aire (C_d·A), con la subida por cadena (ponerla o quitarla, su ángulo, la eficiencia del motor, la rapidez de la cadena y la potencia que pide), o el sistema de frenado.
   - *Lanzador* y *Frenos de ajuste*: x, altura y largo, más la potencia y la aceleración máxima del lanzador, o el coeficiente c de los frenos con la Δv que le quitan al tren. Mientras el tren está adentro, la zona se enciende en el lienzo.
   - *Dictamen*: fuerza g máxima y mínima, rapidez máxima, distancia de frenado, incumplimientos en lenguaje claro (cada uno lleva a su pin), las condiciones de diseño (entre ellas el radio mínimo para carros de 2,8 m, que avisa en qué curva sin rechazar el diseño), «Ver informe de certificación» y un menú «Descargar».
   - *Reglas y precisión*: contacto con la vía (un selector: cada opción dice en su tooltip qué exige), límites de fuerza g y parámetros numéricos.
   - *Estimación*: largo de la vía y de la subida, tiempo de subida, de recorrido y de ciclo, pasajeros por hora, rapidez y fuerza g máximas, segundos de flotación y por encima de 4 g, energía de la subida (kWh) y potencia del motor, energía y potencia pico de frenado, energía de los lanzadores, columnas (cantidad, altura total y la más alta), altura máxima y huella. El tiempo en la estación, los asientos y la separación entre columnas se editan.
   - *Optimizar* (desde el dictamen): se elige un objetivo (menor fuerza g máxima, mayor margen frente a los límites, menor altura H o menor largo) y qué valores se pueden cambiar; por defecto, los del elemento donde ocurre el valor crítico, más H. Con los rangos de la Tabla 2 del anexo (activados por defecto). La búsqueda corre en un Worker con progreso:
     1. **factibilidad**, si el diseño no aprueba: primero la búsqueda de correcciones; si no alcanza, la H que piden las condiciones de energía y, si tampoco, los valores elegidos acercándose a aprobar;
     2. **mejora**: semillas analíticas y búsqueda por coordenadas cíclica con sección áurea en cada valor, hasta 300 simulaciones o una vuelta que mejore menos de 0,5 %;
     3. **verificación** con la simulación completa a dt 0,01 s y los márgenes de las correcciones.

     El resultado es la misma tarjeta que las correcciones (con el puntero, el foco o un toque se ve como pista fantasma; con un clic se aplica y el aviso ofrece «Deshacer»), con los cambios, la mejora y **qué la limita**: se simula un paso más de cada valor y se informa el criterio que falla (por ejemplo, «Contacto con la vía (N > 0) en el loop 1, si la altura inicial pasa a 24,65 m»), el equilibrio entre dos puntos o el borde del rango. También se deshace con Ctrl+Z. La masa y la fricción no se optimizan: son del tren y las ruedas, no de la pista.

     La búsqueda es del taller, no del panel: si se cierra el panel, sigue en el Worker y queda guardada. Al volver con el mismo diseño se recuperan el objetivo, los valores y los rangos elegidos; si ya hay un resultado para esas entradas, se ve enseguida y el botón dice «Ya optimizado con estos valores» (o «Ya buscado con estos valores», si con ellas no se llegó a un diseño que apruebe). Cambiar el objetivo, los valores o los rangos permite buscar de nuevo.
   - *Tren y pasajeros*:
     - cantidad de pasajeros (1 a 24, hasta llenar los 6 carros) con «−» y «+», escrita, con «Llenar los N asientos» o tocando un asiento libre; y masa por carro (en una pantalla angosta, donde la barra muestra solo el ícono, el panel dice también la masa del tren);
     - los asientos se ven por carro (4 por carro); los pasajeros que se agregan tienen su propio nombre y apariencia;
     - por pasajero: avatar (rostro, cabello, ropa, accesorios), estado de ánimo, nombre y masa;
     - vista previa de su reacción a 0 g y a 5 g;
     - carros del tren (1 a 6, de 4 asientos en dos filas de dos; al menos los que piden los pasajeros, los asientos vacíos suman la masa del carro): con más de uno, la simulación es la del tren articulado y cada pasajero reacciona a la fuerza g de su carro. En la escena, los dos pasajeros del lado de atrás de cada fila se dibujan un poco detrás de los del lado visible.
4. **Trazados y escenarios** en el selector de la barra: seis trazados con miniaturas a escala y los escenarios de referencia de la librería. La Guía se abre desde el botón (?), también en el teléfono, con tres pestañas: Escenarios, Criterios y Modelo (nueve tarjetas con su fórmula y un diagrama de cuerpo libre del carro en una pendiente). Los Créditos, desde el menú y desde el (?), muestran el logo, los integrantes y los datos del curso.
5. **Escala real y escena.** Tren, pasajeros, vía, soportes, estación (30 m al final de la zona de frenado) y feria se dibujan a escala real; cuando el tren mide menos de 12 px, un halo con flecha lo señala sin agrandarlo. La subida por cadena es la de la física (§3), y A es su cima: la siguen los rieles, la cadena y sus eslabones, los soportes, el motor y los carros que todavía están detrás de A. Cada carro se dibuja rígido: apoya sus dos ejes sobre el riel y los enganches son barras de largo fijo, también en los loops.
6. **Controles del lienzo.** Arriba a la derecha, **Vista** prende y apaga lo que se dibuja sobre la pista: la franja de fuerza g (con sus colores), los nombres de los tramos, la estela del tren, las flechas de fuerzas (con su leyenda), el medidor de fuerza g y el paisaje. Por defecto, todo menos las flechas y el medidor; lo elegido se recuerda en el navegador. Al pie, «Puntos de la pista» explica cada letra. Abajo a la derecha, junto al zoom, el botón **(?)** abre la Guía, el Recorrido guiado, los Atajos de teclado y los Créditos. En el teléfono, donde la reproducción ocupa todo el ancho, el zoom, «Seguir al tren» y el (?) van en columna debajo de «Vista» (el medidor de fuerza g se corre a su izquierda y la reproducción baja al borde); si no entran (con la hoja de un panel abierta, con las gráficas abiertas o con el teléfono acostado), vuelven a una fila abajo, justo encima de la hoja si la hay.
   - **Flechas de fuerzas:** sobre el carro delantero, en pesos del carro: P (peso), N (normal), f (rodadura), F_aire, F_lanzador, F_freno (estación y ajuste) y F_resorte (con el amortiguador), todas las de ese carro. Con varios carros, la física informa la parte de cada uno: la rodadura sale de su propia normal, el lanzador y los frenos actúan solo sobre los carros que están en su zona, el resorte empuja entero al delantero y el aire se reparte por partes iguales (el modelo tiene un solo C_d·A para el tren). No se dibuja el enganche con el carro de atrás. La normal va perpendicular al carro; las tangenciales, a lo largo de él, en el sentido de la fuerza.
7. **Cámara.** El encuadre va del pie de la subida a F; se acerca con la rueda, con dos dedos o con los botones y se desplaza arrastrando el fondo. Doble clic fuera de la vía vuelve al encuadre, y hay un modo para seguir al tren. Al soltar una manija la vista no cambia mientras el trazado siga entrando en ella.
   - **Reproducción como un video.** La píldora que flota sobre el lienzo recorre el recorrido auditado, sin volver a simular. Muestra el instante y la duración («t = 9,0 / 24,6 s»). La línea de tiempo se arrastra o se maneja con el teclado: flechas ±1 s, RePág/AvPág ±5 s, Inicio y Fin. Tiene «Volver al punto A», «Saltar al final», la velocidad (¼× a 4×) y el espacio para reproducir o pausar; al final, el botón principal repite desde A. Mientras el diseño cambia dice «Auditando…», y al llegar al final de un recorrido rechazado el pin del incumplimiento avisa.
8. **Gráficas** (Chart.js, ejes con unidades), en el pie del taller:
   - **Fila de estado:** el botón «Gráficas» abre y cierra el panel, y al lado van las lecturas en el cabezal: rapidez, fuerza g, energía mecánica y tramo (el instante se lee en la píldora de reproducción). Con el panel abierto, a la derecha, el eje horizontal (tiempo o posición) y «Descargar todas (ZIP)».
   - **Ocho tarjetas en filas parejas:** rapidez, energías, energía disipada, fuerza normal, aceleraciones, fuerza g, energía elástica del frenado y una **personalizada**. Van en cuatro columnas en un panel ancho, en dos en uno mediano y en una en el teléfono. Cada una muestra el recorrido auditado completo desde que se abre el diseño: lo recorrido sólido, lo que falta tenue y una línea en el cabezal, con marcadores A–F, tramos e incumplimientos.
   - **Personalizada:** cualquier magnitud contra cualquier otra (13: tiempo, posición sobre la vía, posición horizontal, altura, rapidez, aceleraciones tangencial y normal, fuerza g, fuerza normal y las cuatro energías). Con tiempo o posición en X lleva las mismas marcas; con otra magnitud, el cabezal es un punto sobre la curva.
   - **Ampliar:** cada tarjeta se ve sola en todo el panel; «Volver» o Esc regresan a la grilla con el foco donde estaba.
   - **Alto ajustable:** se arrastra el borde de arriba del panel, o se usan ↑ y ↓ con el borde enfocado (Shift: pasos más grandes). Va de 200 px al 65 % de la ventana, siempre dejándole al lienzo al menos 200 px. Se recuerda en el navegador, y un doble clic o Enter vuelven al alto por defecto: 360 px, o el 40 % de una ventana baja. En una ventana de menos de 600 px de alto, el panel arranca cerrado.
   - **Descargas:** cada tarjeta se descarga en PNG a 1600 × 900, y «Descargar todas (ZIP)» trae las ocho como se ven en el panel (su eje y la personalizada elegida). Mientras se audita, las descargas esperan el dictamen; si la auditoría falla, sus tooltips dicen «No hay dictamen».

   ![Panel de gráficas a 1440 × 900: la fila de estado con «Gráficas», las lecturas en el cabezal a los 11 s, el eje horizontal y «Descargar todas (ZIP)», y las ocho tarjetas en dos filas de cuatro, la última con la rapidez contra la altura](docs/img/graficas.png)
9. **Informe de certificación**, un documento propio y no una captura de la pantalla:
   - **Contenido:** ficha (diseño, fecha y hora de emisión, tren, masa total, criterios y autores), cinco indicadores y nueve secciones numeradas: resultado, gráficas, puntos de la pista, extremos, frenado, tramos, energía, parámetros y método. Las tres figuras (fuerza g, rapidez y energías) se dibujan a 1600 × 900.
   - **En pantalla:** se ve como una hoja.
   - **PDF:** «Informe (PDF)» baja un A4 de varias páginas, con encabezado y pie numerados; las tablas repiten su encabezado en cada página.
   - **Página web:** se descarga como un archivo autónomo.
   - **Imprimir:** «Imprimir…» (o Ctrl+P con el informe abierto) imprime ese documento, no la ventana del taller.
   - **Descargas:** con el informe abierto, «Descargar» ofrece solo el documento (PDF, página web e «Imprimir…»). El menú «Descargar» del dictamen trae todo:
     - informe en PDF y como página web;
     - datos de cada instante en CSV (resolución completa, igual que `npm run headless`);
     - dictamen en JSON (con la vía);
     - las ocho gráficas en PNG dentro de un ZIP, como se ven en el panel;
     - todo junto en un ZIP.

     Cada gráfica también se descarga sola a 1600 × 900, mida lo que mida la ventana. Mientras se prepara una descarga, un aviso lo dice; si falla (por ejemplo, sin red), el aviso ofrece «Reintentar».
10. **Recursos.**
   - El lienzo se redibuja solo cuando algo cambia. Al reproducir, las lecturas y el cabezal de las gráficas cambian a lo sumo cada 100 ms, y mover el cabezal solo vuelve a dibujar las gráficas (sin recalcular datos ni escalas): con las ocho a la vista, la reproducción sigue a 60 cuadros por segundo.
   - El menú solo trae su propio código. Mientras se mira el menú, el taller baja en segundo plano. Cuando el taller ya está a la vista, se precargan en reposo:
     - las gráficas (Chart.js registra solo líneas, escala lineal, leyenda y tooltip);
     - el informe, la guía, el editor de pasajeros y el panel de correcciones.

     El motor del PDF (pdfmake con la fuente Roboto, dos scripts aparte) se precarga al abrir el Dictamen, así el PDF sale enseguida y también sin red. fflate se descarga al armar el primer ZIP.

     Así abren al instante y siguen andando si después se corta la red. Cada pieza trae sus estilos dentro de su JS. Si una descarga falla, la app lo dice y ofrece «Reintentar»; si el que no llega es el taller, «Recargar la página».
   - El menú usa un logo WebP de 512 px y un video MP4 de fondo con póster. Con movimiento reducido queda solo el póster.

   Bytes del build de producción servido con `vite preview`, en Chrome a 1440 × 900: lo que pide el navegador en cada etapa, con JS y CSS medidos en gzip nivel 9 e imágenes y video en bytes crudos:

   | | Antes del rediseño | Ahora |
   |---|---|---|
   | JS + CSS que baja el menú | 178,5 KB (todo) | 30,4 KB |
   | Al entrar al taller (escritorio, con las gráficas y el worker de auditoría) | +10,4 KB (solo el worker) | +221,2 KB |
   | Precarga en reposo (informe, guía, pasajeros, correcciones) | — | +23,2 KB |
   | Al abrir el Dictamen (motor del PDF: pdfmake y Roboto) | — | +759,3 KB |
   | Al armar el primer ZIP (fflate) | — | +11,8 KB |
   | Imágenes y video del menú | 2,7 MB (PNG de 2 MB + GIF de 712 KB) | 216 KB |

   CPU del hilo principal (métricas de Chrome por CDP, 1440 × 900, build de producción; antes del rediseño se midió en el servidor de desarrollo):

   | | Antes del rediseño | Ahora |
   |---|---|---|
   | En reposo en el taller | 22,7 % | 0 % |
   | Reproduciendo | 47,9 % | ≈ 34 % |

![Informe de certificación en pantalla: ficha, indicadores, secciones numeradas y figuras](docs/img/reporte.png)

## 8. Supuestos, dominio de validez y decisiones numéricas

**Modelo.**
- El tren es una **partícula** (por defecto, como el anexo) o un **tren articulado** de N carros rígidos de masa m/N sobre la coordenada s, separados 3,25 m. Cada carro tiene su peso, su normal (su fuerza g) y su rodadura, y recibe las fuerzas de la zona en que está; los criterios miran el peor carro. Cada estado guarda la parte de cada carro en las fuerzas tangenciales (`cars[i].forces`), que suman las del tren. Los acoples no tienen dinámica propia (el tren es rígido a lo largo de s).
- **Dibujo del tren** (`trainPose`): cada carro es rígido; apoya sus dos ejes (a 1,73 m) sobre el riel, y los enganches son barras de largo fijo `d − 2·1,33 m` entre articulaciones sobre la línea del chasis. La diferencia con la posición de la física (separación d sobre la vía) es de segundo orden en la curvatura: en el anexo, hasta 10,7 cm (el último de 6 carros, en la cima del loop). En una curva más cerrada que el carro (R < 3 m cóncava o R < 1,25 m convexa) no hay pose rígida: se dibuja la más próxima y el Dictamen avisa («Radio mínimo para carros de 2,8 m») sin rechazar el diseño, porque la física sigue siendo la de los carros sobre s.
- La vía es rígida, en un plano vertical, sin peralte ni esfuerzos laterales; la gravedad es uniforme.
- **Fricción** efectiva `μ·|N|` (Coulomb): representa la rodadura y, si no se modela el aire (C_d·A = 0), también el aire. **Aire** cuadrático `½·ρ·C_d·A·v²` (régimen turbulento, válido a las rapideces de una montaña rusa).
- **Frenos de estación**: desaceleración constante a_f. **Frenos de ajuste**: corrientes parásitas `F = −c·v` (lineal en v, como los frenos magnéticos a rapidez moderada). **Lanzador LSM**: `F = min(m·a_máx, P/v)` (límite de fuerza a baja rapidez y de potencia después; sin el modelo eléctrico). **Resorte**: lineal con amortiguador viscoso opcional.
- **Subida por cadena**: no forma parte del recorrido evaluado (t = 0 en A); da su largo, su tiempo y la energía y potencia del motor. Con el tren articulado, al salir los carros de atrás todavía van por la subida (su cima curva y la rampa, con su curvatura): la cadena los sostiene (el tren no baja de v_c mientras avanza; a un tren que retrocede no lo sostiene) y su trabajo entra al balance como energía de entrada, aparte de la de los lanzadores. Por eso, con subida, el tren articulado sale a máx(v₀, v_c). Como la cima (de 8 m de radio como mínimo) sobresale de A cuando la caída es empinada, un tren corto puede arrancar con el centro de masa por encima de A: en «Tres loops», con 2 carros, 0,37 m más arriba, y el delantero llega a 5,00 g en el loop 1 (la partícula, 4,50 g); con trenes largos, los de la rampa lo dejan por debajo (2,0 m en el anexo con 6 carros).

**Dominio de validez.** Rapideces de hasta unos 50 m/s, fuerza g entre −3 y 10 g, trazados planos (2D) con loops de la familia en lágrima y colinas de Hermite. Las uniones entre tramos de Hermite son continuas en posición y pendiente pero pueden tener saltos de curvatura, que se traducen en saltos de la fuerza normal (como un cambio brusco de curvatura en una vía real). Fuera del modelo: vibraciones, torsión y peralte, efectos laterales, rozamiento de los acoples, y la dinámica de los pasajeros sobre el asiento.

**Por qué RK4 y su subpaso.** Runge–Kutta de orden 4 sobre `[s, v, E_dis, W_entrada]` con subpaso ≤ 1 ms (el que propone el anexo) y ≤ 3 % del período del resorte. Medido en el diseño del anexo sin fricción hasta la zona de frenado: con Euler explícito el error de energía llega a 0,10 % con 1 ms (y a 0,01 % con 0,1 ms: es de primer orden); con RK4 y 1 ms es 3·10⁻⁷. La convergencia se comprueba contra 0,25 ms (1e-5 relativo). Es explícito y estable para la rigidez del resorte gracias al límite del paso.

**Discontinuidades y eventos.** Las fuerzas que cambian de golpe (entrada al frenado, bordes de cada lanzador y frenos de ajuste, carros que dejan la subida) se localizan por bisección (35 iteraciones), en los dos sentidos. El paso que llega a un borde se integra con la fuerza del lado donde está el tren: si sus etapas vieran la fuerza del otro lado, el lanzador empujaría antes de entrar (el error medido era 1,6e-4 en la rapidez). Con un carro, los frenos de estación se integran en forma cerrada desde la entrada exacta (MRUA, o `dv/dt = −(a + k·v²)` con aire); con el tren articulado, con RK4 y un evento por cada carro que entra.

**Corrección del reposo con fricción de Coulomb.** Cuando la fricción detendría al tren dentro del paso (|v| < |a|·h), las etapas de RK4 cambian el signo de la fricción y se anulan (k₁ + 2k₂ + 2k₃ + k₄ = 0): la rapidez quedaba fija en ~3·10⁻⁵ m/s y el recorrido terminaba en «tiempo agotado». Ese tramo se integra en forma cerrada (aceleración constante hasta v = 0) y después se comprueba si la fricción estática lo sostiene (reposo) o si el tren arranca en sentido contrario.

**Reposo sobre el resorte con amortiguador.** Con un amortiguador fuerte, la vuelta del resorte es sobreamortiguada (τ ≈ c/k): el tren se acerca a su equilibrio cada vez más lento y nunca llega a v = 0, porque la fricción de Coulomb del modelo (μ_s = μ_k) no lo sostiene antes. La animación parecía quieta mientras la corrida seguía (con c = 8000 N·s/m, 23 s de cola; con 20 000 y 40 000 N·s/m, «tiempo agotado»). Dentro de la zona de frenado con resorte, el tren se da por detenido por debajo de 1 cm/s (`SPRING_REST_SPEED`: menos de 0,2 mm por cuadro) y cuando lo que la fuerza neta todavía puede llevarlo, |a|·m/k, es menor que 5 mm (`SPRING_REST_EXCURSION`). En la cola sobreamortiguada el resorte y el amortiguador casi se equilibran y ese recorrido es diminuto; en el extremo de una oscilación, en cambio, |a|·m/k es la compresión que le falta devolver, así que una oscilación no se corta, tampoco con un resorte blando y un tren pesado (donde |a| es chica aunque falten metros). Sin amortiguador el resorte devuelve al tren hacia atrás como antes.

**Tren articulado frente al relevamiento.** El relevamiento estimaba que con 6 carros la fuerza g aumentaba en los extremos (4,92 g frente a 4,66 g). La simulación da lo contrario en el loop del anexo: con el delantero en A, el centro de masa de un tren de 6 carros sale unos 2,0 m más abajo (los de atrás van por la cima y la rampa de la subida), así que llega más lento a la base: el peor carro, el delantero, siente 4,38 g frente a 4,53 g de la partícula, y el último 4,15 g. La estimación no contaba esa altura del centro de masa.

**Limitaciones.** Los escenarios de referencia son de partícula, para conservar los resultados del anexo. El estimador usa supuestos editables (tiempo en la estación, asientos, separación entre columnas) y no estima costos.

## 9. Licencia

MIT.

## 10. Verificación antes de entregar

Desde la raíz del repositorio, con dependencias instaladas, ejecutar en este orden:

```bash
npm install
npm test
npm run headless
npm run build
```

Comprobar que `npm test` finaliza sin fallos, que el script headless produce `output/certification.csv` y `output/certification.summary.json`, que el build compila y que los enlaces públicos abren. Si se actualizan los archivos de física o de pruebas, repetir las verificaciones y consignar el resultado real, sin reutilizar conteos anteriores.
