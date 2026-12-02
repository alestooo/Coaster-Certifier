/**
 * La lista de descargas del exportador, con el ícono de cada una, lista para
 * el menú «Descargar» (Dictamen e informe). Desde el informe abierto, cada
 * descarga lleva la emisión de la hoja (`issuedAt`).
 */
import { Braces, ChartLine, FileArchive, FileText, Globe, Printer, Sheet } from "lucide-svelte";
import type { IconComponent } from "../../lib/ui/icon";
import type { DownloadId, DownloadItem } from "../../lib/report/exporter";

const ICONS: Readonly<Record<DownloadId, IconComponent>> = {
  pdf: FileText,
  html: Globe,
  print: Printer,
  csv: Sheet,
  json: Braces,
  charts: ChartLine,
  all: FileArchive
};

export interface DownloadMenuItem {
  id: DownloadId;
  label: string;
  icon: IconComponent;
  onSelect: () => void;
}

export function downloadMenu(items: readonly DownloadItem[], issuedAt: () => Date | undefined = () => undefined): DownloadMenuItem[] {
  return items.map(item => ({ id: item.id, label: item.label, icon: ICONS[item.id], onSelect: () => void item.run(issuedAt()) }));
}
