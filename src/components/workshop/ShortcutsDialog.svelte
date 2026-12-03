<script lang="ts">
  import Dialog from "../ui/Dialog.svelte";
  import { SHORTCUTS, MOD, modifierKey } from "../../lib/shortcuts";

  let dialog: Dialog;
  const modifier = modifierKey(typeof navigator === "undefined" ? "" : navigator.platform);
  const withModifier = (text: string) => text.replaceAll(MOD, modifier);

  export function open() {
    dialog.showModal();
  }
</script>

<Dialog bind:this={dialog} title="Atajos de teclado" class="shortcuts-dialog">
  <table>
    <tbody>
      {#each SHORTCUTS as shortcut, index (index)}
        <tr>
          <th scope="row">
            <!-- Con el modificador es una combinación (Ctrl + Z); sin él, teclas alternativas (← ↑ → ↓). -->
            {#each shortcut.keys as key, position (position)}{#if position > 0}<span class="plus" aria-hidden="true">{shortcut.keys.includes(MOD) ? " + " : " "}</span>{/if}<kbd>{withModifier(key)}</kbd>{/each}
          </th>
          <td>
            {withModifier(shortcut.action)}
            {#if shortcut.where}<span class="where">{shortcut.where}</span>{/if}
          </td>
        </tr>
      {/each}
    </tbody>
  </table>
</Dialog>

<style>
  :global(.dialog.shortcuts-dialog) {
    width: min(520px, calc(100vw - 32px));
  }

  table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--text-13);
  }

  tr + tr {
    border-top: 1px solid var(--border);
  }

  th,
  td {
    padding: var(--space-2) var(--space-1);
    text-align: left;
    vertical-align: baseline;
  }

  /* Las celdas de los extremos se alinean con el título del diálogo. */
  th:first-child {
    padding-left: var(--space-6);
  }

  td:last-child {
    padding-right: var(--space-6);
  }

  @media (max-width: 700px) {
    th:first-child {
      padding-left: var(--space-4);
    }

    td:last-child {
      padding-right: var(--space-4);
    }
  }

  th {
    width: 1%;
    padding-right: var(--space-4);
    font-weight: var(--weight-bold);
    white-space: nowrap;
  }

  kbd {
    display: inline-block;
    min-width: 1.6em;
    padding: 1px 6px;
    border: 1px solid var(--border-strong);
    border-bottom-width: 2px;
    border-radius: var(--radius-sm);
    background: var(--surface-soft);
    font: inherit;
    font-size: var(--text-12);
    text-align: center;
  }

  .plus {
    color: var(--muted);
  }

  .where {
    display: block;
    color: var(--muted);
    font-size: var(--text-12);
  }
</style>
