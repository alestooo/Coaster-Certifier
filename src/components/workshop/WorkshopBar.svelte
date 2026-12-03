<script lang="ts">
  import { RollerCoaster, Users, Undo2, Redo2, SlidersHorizontal, ShieldCheck, ShieldAlert, TriangleAlert, Calculator } from "lucide-svelte";
  import Spinner from "../ui/Spinner.svelte";
  import TemplatePicker from "./TemplatePicker.svelte";
  import type { AuditReport } from "../../lib/audit";
  import type { AuditStatus } from "../../lib/live-audit.svelte";
  import type { MapId } from "../../game/maps";
  import type { ScenarioId } from "../../game/scenarios";
  import type { PanelMode } from "../../lib/panel";
  import { MOD, modifierKey, shortcutText } from "../../lib/shortcuts";
  import { settledVerdictText } from "../../lib/verdict-notice";

  interface Props {
    mapId: MapId;
    passengerSummary: string;
    canUndo: boolean;
    canRedo: boolean;
    report: AuditReport | null;
    status: AuditStatus;
    invalid: boolean;
    panel: PanelMode | null;
    onHome: () => void;
    onTemplate: (mapId: MapId) => void;
    onScenario: (id: ScenarioId) => void;
    onPanel: (mode: Exclude<PanelMode, "selection">) => void;
    onUndo: () => void;
    onRedo: () => void;
  }

  let { mapId, passengerSummary, canUndo, canRedo, report, status, invalid, panel, onHome, onTemplate, onScenario, onPanel, onUndo, onRedo }: Props = $props();

  /** ⌘ en Mac, Ctrl en los demás: lo mismo que el diálogo de atajos. */
  const modifier = modifierKey(typeof navigator === "undefined" ? "" : navigator.platform);

  let verdict = $derived.by(() => {
    if (invalid) return { kind: "warn", icon: TriangleAlert, short: "Valor inválido", text: "Valor fuera de rango: el dictamen es del último diseño válido" };
    if (status === "error") return { kind: "warn", icon: TriangleAlert, short: "Sin dictamen", text: "No se pudo auditar el diseño" };
    if (!report || status === "working") return { kind: "idle", icon: null, short: "Auditando…", text: "Auditando…" };
    return report.approved
      ? { kind: "ok", icon: ShieldCheck, short: "Aprobado", text: "Aprobado" }
      : { kind: "bad", icon: ShieldAlert, short: "Rechazado", text: report.title };
  });

  /** Lo último que dijo la región viva (se recuerda mientras se audita). */
  let lastSpoken = "";
  /** Lo que anuncia la región viva: solo dictámenes, no «Auditando…». */
  let spoken = $derived((lastSpoken = settledVerdictText(lastSpoken, verdict)));
</script>

<header class="bar">
  <button type="button" class="home" aria-label="Volver al menú" title="Volver al menú" onclick={onHome}>
    <RollerCoaster size={20} />
  </button>

  <TemplatePicker {mapId} {onTemplate} {onScenario} />

  <button
    type="button"
    class="chip toggle-button"
    aria-pressed={panel === "passengers"}
    aria-label={`Tren y pasajeros: ${passengerSummary.replace(" · ", ", ")} en total`}
    title="Tren y pasajeros"
    data-tour="passengers"
    onclick={() => onPanel("passengers")}
  >
    <Users size={15} /> <span>{passengerSummary}</span>
  </button>

  <span class="spacer"></span>

  <div class="group" role="group" aria-label="Historial">
    <button type="button" class="icon" aria-label="Deshacer" title={`Deshacer (${shortcutText([MOD, "Z"], modifier)})`} disabled={!canUndo} onclick={onUndo}><Undo2 size={16} /></button>
    <button type="button" class="icon" aria-label="Rehacer" title={`Rehacer (${shortcutText([MOD, "Shift", "Z"], modifier)})`} disabled={!canRedo} onclick={onRedo}><Redo2 size={16} /></button>
  </div>

  <button type="button" class="icon labelled toggle-button" aria-pressed={panel === "rules"} title="Reglas de certificación y precisión" onclick={() => onPanel("rules")}>
    <SlidersHorizontal size={16} /> <span>Reglas</span>
  </button>

  <button type="button" class="icon labelled toggle-button" aria-pressed={panel === "estimate"} title="Estimación: capacidad, energía y estructura" data-tour="estimate" onclick={() => onPanel("estimate")}>
    <Calculator size={16} /> <span>Estimación</span>
  </button>

  <button
    type="button"
    class="verdict {verdict.kind}"
    class:active={panel === "verdict"}
    aria-pressed={panel === "verdict"}
    title={verdict.kind === "ok" || verdict.kind === "idle" ? "Ver el dictamen" : `${verdict.text}. Ver el dictamen`}
    data-tour="verdict"
    onclick={() => onPanel("verdict")}
  >
    <span class="verdict-icon">{#if verdict.icon}<verdict.icon size={16} />{:else}<Spinner size={16} />{/if}</span>
    <!-- Se ve una palabra (en el teléfono, solo el ícono); el motivo completo es el nombre del botón. -->
    <span class="verdict-word" aria-hidden="true">{verdict.short}</span>
    <span class="visually-hidden">{verdict.text}</span>
  </button>
  <!-- Fuera del botón (lo de adentro de un botón no se anuncia): cada cambio de dictamen se lee una vez. -->
  <span class="visually-hidden" role="status" aria-live="polite">{spoken}</span>
</header>

<style>
  .bar {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 52px;
    padding: 0 10px;
    border-bottom: 1px solid var(--border);
    background: var(--surface);
    box-sizing: border-box;
    min-width: 0;
  }

  .spacer {
    flex: 1;
  }

  button {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    height: 36px;
    border: 1px solid transparent;
    border-radius: 10px;
    background: transparent;
    color: var(--text-soft);
    font: inherit;
    font-size: 13px;
    font-weight: 800;
    white-space: nowrap;
    cursor: pointer;
    transition: background 0.15s, border-color 0.15s, color 0.15s;
  }

  button:hover:not(:disabled) {
    background: var(--surface-soft);
  }

  button:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .home {
    justify-content: center;
    width: 36px;
    color: var(--primary);
  }

  .chip {
    padding: 0 10px;
    border-color: var(--border);
  }

  .icon {
    justify-content: center;
    min-width: 36px;
    padding: 0 8px;
  }

  .group {
    display: flex;
    gap: 2px;
  }

  .verdict {
    padding: 0 12px;
    border-radius: 999px;
    border-color: var(--border);
    background: var(--surface-soft);
  }

  .verdict.ok {
    border-color: var(--success-border);
    background: var(--success-soft);
    color: var(--success-text);
  }

  .verdict.bad {
    border-color: var(--danger-border);
    background: var(--danger-soft);
    color: var(--danger-text);
  }

  .verdict.warn {
    border-color: var(--warn-border);
    background: var(--accent-soft);
    color: var(--warn-text);
  }

  .verdict.active {
    box-shadow: 0 0 0 2px var(--primary-soft), 0 0 0 3px var(--border-strong);
  }

  .verdict-icon {
    display: inline-flex;
  }

  @media (max-width: 860px) {
    .labelled span,
    .chip span {
      display: none;
    }

  }

  /* Teléfono: solo el ícono y el color; el motivo va en los avisos. */
  @media (max-width: 700px) {
    .verdict {
      justify-content: center;
      width: 40px;
      height: 40px;
      padding: 0;
    }

    .verdict-word {
      display: none;
    }
  }

  @media (max-width: 520px) {
    .bar {
      gap: 2px;
      padding: 0 6px;
    }

    .bar > :global(.trigger) {
      flex: 1;
      font-size: 13.5px;
    }

    .spacer,
    .group .icon:last-child {
      display: none;
    }
  }
</style>
