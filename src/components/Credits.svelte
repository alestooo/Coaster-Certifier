<script lang="ts">
  import Dialog from "./ui/Dialog.svelte";
  import { CREDITS, initials } from "../lib/credits";

  let {
    open = false,
    onClose
  }: {
    open: boolean;
    onClose: () => void;
  } = $props();

  const LOGO = "/assets/images/coaster-certifier-logo.webp";
  const LOGO_PX = 56;

  let dialog = $state<ReturnType<typeof Dialog>>();

  $effect(() => {
    if (!dialog) return;

    if (open && !dialog.isOpen()) dialog.showModal();
    else if (!open && dialog.isOpen()) dialog.close();
  });
</script>

<Dialog bind:this={dialog} title="Créditos" narrow {onClose}>
  <div class="credits">
    <header>
      <img src={LOGO} width={LOGO_PX} height={LOGO_PX} alt={CREDITS.app} />
      <div>
        <strong>{CREDITS.app}</strong>
        <span>{CREDITS.project}</span>
      </div>
    </header>

    <h3 id="credits-team">Integrantes · {CREDITS.group}</h3>
    <ul aria-labelledby="credits-team">
      {#each CREDITS.team as name (name)}
        <li><span class="initials" aria-hidden="true">{initials(name)}</span>{name}</li>
      {/each}
    </ul>

    <dl>
      {#each CREDITS.course as fact (fact.label)}
        <div>
          <dt>{fact.label}</dt>
          <dd>{fact.value}</dd>
        </div>
      {/each}
    </dl>
  </div>
</Dialog>

<style>
  .credits {
    display: grid;
    gap: var(--space-4);
    padding: var(--space-4) var(--space-6) var(--space-6);
  }

  header {
    display: flex;
    align-items: center;
    gap: var(--space-3);
  }

  header img {
    flex: none;
    border-radius: var(--radius-md);
  }

  header div {
    display: grid;
    gap: 2px;
  }

  header strong {
    color: var(--text);
    font-size: var(--text-16);
  }

  header span {
    color: var(--text-soft);
    font-size: var(--text-13);
  }

  h3 {
    margin: 0;
    color: var(--muted);
    font-size: var(--text-12);
    font-weight: var(--weight-bold);
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }

  ul {
    display: grid;
    gap: var(--space-2);
    margin: calc(-1 * var(--space-2)) 0 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    color: var(--text);
    font-size: var(--text-14);
  }

  .initials {
    display: grid;
    flex: none;
    place-items: center;
    width: 32px;
    height: 32px;
    border-radius: var(--radius-pill);
    background: var(--primary-soft);
    color: var(--primary-strong);
    font-size: var(--text-12);
    font-weight: var(--weight-bold);
  }

  dl {
    display: grid;
    gap: var(--space-2);
    margin: 0;
    padding: var(--space-3);
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    background: var(--surface-soft);
  }

  dl div {
    display: grid;
    grid-template-columns: 96px 1fr;
    gap: var(--space-3);
  }

  dt {
    color: var(--muted);
    font-size: var(--text-12);
    font-weight: var(--weight-bold);
  }

  dd {
    margin: 0;
    color: var(--text);
    font-size: var(--text-13);
  }
</style>
