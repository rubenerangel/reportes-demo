import { readdirSync } from "node:fs";
import { join } from "node:path";
import { generarReporte } from "./report.js";
import { revisarCifras } from "./eval-numbers.js";

const dir = "evals/cases";
const casos = readdirSync(dir).filter((f) => f.endsWith(".csv")).sort();
let fallidos = 0;

for (const caso of casos) {
  try {
    const { kpis, reporte, filasExcluidas } = await generarReporte(join(dir, caso));
    if (!reporte) {
      fallidos++;
      console.log(`${caso}: FALLA, el modelo no devolvió reporte`);
      continue;
    }
    const { revisados, fallos } = revisarCifras(kpis, reporte);
    if (fallos.length) fallidos++;
    console.log(
      `${caso}: ${fallos.length ? `FALLA, cifras fuera de los KPIs: ${fallos.join(", ")}` : "OK"}` +
        ` (${revisados} números, ${filasExcluidas.length} filas excluidas)`
    );
  } catch (err) {
    fallidos++;
    console.log(`${caso}: FALLA, error: ${err instanceof Error ? err.message : String(err)}`);
  }
}

console.log(`${casos.length - fallidos}/${casos.length} casos OK`);
if (fallidos || casos.length === 0) process.exitCode = 1;
