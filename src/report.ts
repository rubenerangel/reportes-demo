import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { readFileSync, realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { parse } from "csv-parse/sync";

type Row = { fecha: string; sucursal: string; producto: string; unidades: string; precio: string };

const Reporte = z.object({
  resumen: z.string(),
  hallazgos: z.array(z.string()),
  recomendaciones: z.array(z.string()),
});

export async function generarReporte(ruta: string) {
  const rows = parse(readFileSync(ruta), { columns: true, info: true, skip_empty_lines: true }) as unknown as { record: Row; info: { lines: number } }[];

  const kpis = { total: 0, unidades: 0, porSucursal: {} as Record<string, number>, porProducto: {} as Record<string, number> };
  const filasExcluidas: { linea: number; motivo: string }[] = [];
  for (const { record: r, info } of rows) {
    const motivos = (["unidades", "precio"] as const).flatMap((campo) => {
      if (r[campo].trim() === "") return [`${campo} vacío`];
      return Number.isFinite(Number(r[campo])) ? [] : [`${campo} no numérico`];
    });
    if (motivos.length) {
      filasExcluidas.push({ linea: info.lines, motivo: motivos.join(", ") });
      continue;
    }
    const venta = Number(r.unidades) * Number(r.precio);
    kpis.total += venta;
    kpis.unidades += Number(r.unidades);
    kpis.porSucursal[r.sucursal] = (kpis.porSucursal[r.sucursal] ?? 0) + venta;
    kpis.porProducto[r.producto] = (kpis.porProducto[r.producto] ?? 0) + venta;
  }

  const client = new Anthropic();
  const res = await client.messages.parse({
    model: "claude-opus-5-5",
    max_tokens: 16000,
    output_config: { effort: "low", format: zodOutputFormat(Reporte) },
    system: "Eres analista de ventas de una pyme. Usa solo las cifras del JSON de KPIs; no calcules ni inventes otras.",
    messages: [{ role: "user", content: `KPIs de la semana:\n${JSON.stringify(kpis)}` }],
  });
  if (res.stop_reason === "refusal") throw new Error("El modelo rechazó la solicitud");
  return { kpis, reporte: res.parsed_output, usage: res.usage, filasExcluidas };
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  console.log(JSON.stringify(await generarReporte(process.argv[2] ?? "data/ventas.csv"), null, 2));
}
