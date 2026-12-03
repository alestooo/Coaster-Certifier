<script lang="ts">
  import SliderField from "../ui/SliderField.svelte";
  import Disclosure from "../ui/Disclosure.svelte";
  import Segmented from "../ui/Segmented.svelte";
  import { visibleGroups, CONTACT_OPTIONS } from "../../lib/field-definitions";
  import type { SimulationConfig } from "../../lib/types";

  interface Props {
    draft: SimulationConfig;
    errorField: string;
    errorMessage: string;
    onPatch: (patch: Partial<SimulationConfig>) => void;
    onGesture?: (active: boolean) => void;
  }

  let { draft, errorField, errorMessage, onPatch, onGesture = () => {} }: Props = $props();

  // Qué exige cada regla va en el tooltip de la opción y en la Guía («Criterios»).
  const CONTACT_SEGMENTS = CONTACT_OPTIONS.map(option => ({ value: option.value, label: option.title, hint: option.description }));

  let groups = $derived(visibleGroups(draft));
  let criteria = $derived(groups.find(group => group.id === "criteria")?.fields ?? []);
  let numeric = $derived(groups.find(group => group.id === "numeric")?.fields ?? []);
</script>

<h3 class="first">Contacto con la vía</h3>
<div class="contact">
  <Segmented label="Contacto con la vía" block value={draft.contactModel} options={CONTACT_SEGMENTS} onChange={contactModel => onPatch({ contactModel })} />
</div>

<h3>Límites de certificación</h3>
{#each criteria as field (field.key)}
  <SliderField {field} config={draft} error={errorField === field.key ? errorMessage : ""} onInput={value => onPatch({ [field.key]: value })} {onGesture} />
{/each}

<div class="numeric">
  <Disclosure summary="Precisión numérica">
    {#each numeric as field (field.key)}
      <SliderField {field} config={draft} error={errorField === field.key ? errorMessage : ""} onInput={value => onPatch({ [field.key]: value })} {onGesture} />
    {/each}
  </Disclosure>
</div>

<style>
  h3 {
    margin: 18px 0 2px;
    font-size: 11px;
    font-weight: 900;
    letter-spacing: 1.5px;
    text-transform: uppercase;
    color: var(--muted);
  }

  h3.first {
    margin-top: var(--space-1);
  }

  .contact {
    margin-top: var(--space-2);
  }

  .numeric {
    margin-top: var(--space-3);
    padding-top: var(--space-2);
    border-top: 1px solid var(--border);
  }
</style>
