/**
 * La lista de descargas del exportador, con el ícono de cada una, lista para
 * el menú «Descargar». El dictamen las ofrece todas; el informe abierto, solo
 * las del documento (sus datos, gráficas y JSON ya están en el dictamen). Desde
 * el informe, cada descarga lleva la emisión de la hoja (`issuedAt`).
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

/** Lo que se descarga desde el informe abierto: el documento mismo, en este orden. */
export const REPORT_DOWNLOADS: readonly DownloadId[] = Object.freeze(["pdf", "html", "print"]);

export function downloadMenu(items: readonly DownloadItem[], issuedAt: () => Date | undefined = () => undefined): DownloadMenuItem[] {
  return items.map(item => ({ id: item.id, label: item.label, icon: ICONS[item.id], onSelect: () => void item.run(issuedAt()) }));
}

/** El menú «Descargar» del informe abierto: solo el documento (PDF, página web, imprimir). */
export function reportDownloadMenu(items: readonly DownloadItem[], issuedAt: () => Date | undefined = () => undefined): DownloadMenuItem[] {
  const ofReport = REPORT_DOWNLOADS.flatMap(id => items.filter(item => item.id === id));
  return downloadMenu(ofReport, issuedAt);
}
