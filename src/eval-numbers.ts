import { readFileSync, realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";
import type { Kpis } from "./report.js";

// "9.537.000" -> 9537000, "62,6" -> 62.6, "-$160.000" -> -160000 (dot for thousands, comma for decimals)
function aNumero(crudo: string): number {
  const negativo = /^[-−]/.test(crudo);
  const [entero, decimal] = crudo.replace(/[^\d.,]/g, "").replace(/\./g, "").split(",");
  const n = Number(decimal === undefined ? entero : `${entero}.${decimal}`);
  return negativo ? -n : n;
}

export function revisarCifras(
  kpis: Kpis,
  reporte: { resumen: string; hallazgos: string[]; recomendaciones: string[] },
): { revisados: number; fallos: string[] } {
  // Every number in the KPIs, nested ones included, is an allowed figure
  const permitidos = new Set<number>(
    Object.values(kpis).flatMap((v) => (typeof v === "number" ? [v] : Object.values(v))),
  );

  // Branch and product names come from the CSV and may hold digits ("Cemento 50kg", "Varilla 1/2"): remove them first
  const nombres = [...Object.keys(kpis.porSucursal), ...Object.keys(kpis.porProducto)].sort((a, b) => b.length - a.length);
  let texto = [reporte.resumen, ...reporte.hallazgos, ...reporte.recomendaciones].join("\n");
  for (const nombre of nombres) {
    texto = texto.replace(new RegExp(nombre.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&"), "gi"), " ");
  }

  const encontrados = texto.match(/(?<!\d)(?:[-−]\s?\$?\s?)?\d+(?:[.,]\d+)*/g) ?? [];
  const fallos = encontrados.filter((crudo) => !permitidos.has(aNumero(crudo)));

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