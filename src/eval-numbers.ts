import { readFileSync, realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";

export function revisarCifras(
  kpis: { total: number; unidades: number; porSucursal: Record<string, number>; porProducto: Record<string, number> },
  reporte: { resumen: string; hallazgos: string[]; recomendaciones: string[] },
): { revisados: number; fallos: string[] } {
  const permitidos = new Set<number>([
    kpis.total,
    kpis.unidades,
    ...Object.values(kpis.porSucursal),
    ...Object.values(kpis.porProducto),
  ]);

  const texto = [reporte.resumen, ...reporte.hallazgos, ...reporte.recomendaciones].join("\n");
  const encontrados = texto.match(/\d[\d.,]*\d|\d/g) ?? [];
  const fallos: string[] = [];

  for (const crudo of encontrados) {
    const n = Number(crudo.replace(/[.,]/g, ""));
    if (n < 100) continue; // ignora conteos chicos como "2 sucursales" o "50kg"
    if (!permitidos.has(n)) fallos.push(crudo);
  }

  return { revisados: encontrados.length, fallos };
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const { kpis, reporte } = JSON.parse(readFileSync("out/report.json", "utf8"));
  const { revisados, fallos } = revisarCifras(kpis, reporte);
  console.log(
    fallos.length
      ? `FALLA: cifras que no están en los KPIs: ${fallos.join(", ")}`
      : `OK: ${revisados} números revisados`
  );
  process.exit(fallos.length ? 1 : 0);
}
