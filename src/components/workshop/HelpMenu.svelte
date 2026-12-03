<script lang="ts">
  import { CircleHelp, BookOpen, Route, Keyboard, Award } from "lucide-svelte";
  import ActionMenu from "../ui/ActionMenu.svelte";

  /** El botón (?) del lienzo: toda la ayuda en un solo lugar. */
  interface Props {
    onGuide: () => void;
    onTour: () => void;
    onShortcuts: () => void;
    onCredits: () => void;
  }

  let { onGuide, onTour, onShortcuts, onCredits }: Props = $props();

  let items = $derived([
    { id: "guide", label: "Guía", icon: BookOpen, onSelect: onGuide },
    { id: "tour", label: "Recorrido guiado", icon: Route, onSelect: onTour },
    { id: "shortcuts", label: "Atajos de teclado", icon: Keyboard, onSelect: onShortcuts },
    { id: "credits", label: "Créditos", icon: Award, onSelect: onCredits }
  ]);
</script>

<ActionMenu label="Ayuda" icon={CircleHelp} {items} appearance="round" side="above" align="end" tour="help" />
