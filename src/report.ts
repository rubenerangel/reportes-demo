import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { readFileSync } from "node:fs";
import { parse } from "csv-parse/sync";

type Row = { fecha: string; sucursal: string; producto: string; unidades: string; precio: string };
const rows: Row[] = parse(readFileSync("data/ventas.csv"), { columns: true });

const kpis = { total: 0, unidades: 0, porSucursal: {} as Record<string, number>, porProducto: {} as Record<string, number> };
for (const r of rows) {
  const venta = Number(r.unidades) * Number(r.precio);
  kpis.total += venta;
  kpis.unidades += Number(r.unidades);
  kpis.porSucursal[r.sucursal] = (kpis.porSucursal[r.sucursal] ?? 0) + venta;
  kpis.porProducto[r.producto] = (kpis.porProducto[r.producto] ?? 0) + venta;
}

const Reporte = z.object({
  resumen: z.string(),
  hallazgos: z.array(z.string()),
  recomendaciones: z.array(z.string()),
});

const client = new Anthropic();
const res = await client.messages.parse({
  model: "claude-opus-5-5",
  max_tokens: 16000,
  output_config: { effort: "low", format: zodOutputFormat(Reporte) },
  system: "Eres analista de ventas de una pyme. Usa solo las cifras del JSON de KPIs; no calcules ni inventes otras.",
  messages: [{ role: "user", content: `KPIs de la semana:\n${JSON.stringify(kpis)}` }],
});
if (res.stop_reason === "refusal") throw new Error("El modelo rechazó la solicitud");
console.log(JSON.stringify({ kpis, reporte: res.parsed_output, usage: res.usage }, null, 2));
