/**
 * Coaster-Certifier · Librería de física
 *
 * API pública del motor de simulación. Todas las funciones son puras,
 * deterministas y trabajan en unidades del Sistema Internacional.
 * Ningún módulo de esta carpeta depende del navegador ni de la interfaz.
 */

export {
  DEFAULT_CONFIG,
  CONFIG_LIMITS,
  CUSTOM_LIMITS,
  MAP_IDS,
  BRAKE_MODES,
  CONTACT_MODELS,
  ConfigError,
  resolveConfig,
  assertLoopShape
} from "./config.js";

export * from "./constants.js";

export {
  buildTrack,
  geometryAt,
  buildLift,
  createLift,
  liftGeometryAt,
  railGeometryAt,
  liftPolyline,
  liftHeightAt,
  segmentPoint,
  hermitePoint,
  createLoop,
  loopPoint,
  loopExtent,
  hillHalfWidth,
  layoutNodes,
  compileElements,
  legacyElements,
  validateElements,
  withElement,
  copyElement,
  mergeConfigPatch,
  LEGACY_TRACK_KEYS,
  MAX_TRACK_ELEMENTS,
  DEFAULT_LIFT,
  LIFT_LIMITS,
  ZONE_LIMITS
} from "./track/index.js";

export { calculateForces, resistiveForce } from "./dynamics/forces.js";
export { calculateEnergies, initialEnergy } from "./dynamics/energy.js";
export { boosterForce, boosterWork } from "./dynamics/booster.js";
export { liftMetrics } from "./dynamics/lift.js";
export { trainPose, couplingLength } from "./dynamics/train-pose.js";
export { tightestCurve, carFitCheck } from "./evaluation/car-fit.js";
export { timeIndex } from "./history.js";
export { estimateRide, ESTIMATE_ASSUMPTIONS } from "./estimate/index.js";
export * from "./dynamics/kinematics.js";

export { rk4 } from "./integration/rk4.js";
export { createInitialState, step, makeState } from "./integration/step.js";

export { evaluateState, CRITERIA } from "./evaluation/criteria.js";
export { summarizeRun, interpolateAtDistance } from "./evaluation/summary.js";
export { evaluateRun, checkDesignConditions } from "./evaluation/verdict.js";

export { runSimulation } from "./run.js";
export { toCsv, CSV_COLUMNS } from "./export/csv.js";

export {
  recommendationSearch,
  explainFailure,
  candidateList,
  changesBetween,
  RECOMMENDATION_FIELDS
} from "./recommendations/index.js";

export {
  optimizeDesign,
  defaultVariables,
  optimizationVariables,
  readVariable,
  writeVariable,
  OBJECTIVES,
  ANNEX_RANGES,
  OPTIMIZATION_BUDGET
} from "./optimization/index.js";

export { SCENARIOS, findScenario } from "./scenarios.js";
