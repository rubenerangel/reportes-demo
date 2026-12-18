import { readFileSync } from "node:fs";

const { kpis, reporte } = JSON.parse(readFileSync("out/report.json", "utf8"));
const permitidos = new Set<number>([
  kpis.total,
  kpis.unidades,
  ...Object.values(kpis.porSucursal as Record<string, number>),
  ...Object.values(kpis.porProducto as Record<string, number>),
]);

const texto = [reporte.resumen, ...reporte.hallazgos, ...reporte.recomendaciones].join("\n");
const encontrados = texto.match(/\d[\d.,]*\d|\d/g) ?? [];
const fallos: string[] = [];

for (const crudo of encontrados) {
  const n = Number(crudo.replace(/[.,]/g, ""));
  if (n < 100) continue; // ignora conteos chicos como "2 sucursales" o "50kg"
  if (!permitidos.has(n)) fallos.push(crudo);
}

console.log(
  fallos.length
    ? `FALLA: cifras que no están en los KPIs: ${fallos.join(", ")}`
    : `OK: ${encontrados.length} números revisados`
);
process.exit(fallos.length ? 1 : 0);
