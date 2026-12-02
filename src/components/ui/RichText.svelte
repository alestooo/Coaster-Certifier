<script lang="ts">
  import type { RichText } from "../../lib/report/rich";

  /** Texto del informe con subíndices, superíndices y cursivas reales. */
  let { text }: { text: RichText } = $props();
</script>

{#each text as run, index (index)}{#if run.sub}<sub>{run.text}</sub>{:else if run.sup}<sup>{run.text}</sup>{:else if run.italic}<i>{run.text}</i>{:else}{run.text}{/if}{/each}

<style>
  sub,
  sup {
    font-size: 0.72em;
    font-style: normal;
    line-height: 0;
  }
</style>
