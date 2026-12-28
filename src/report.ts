import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { readFileSync, realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { parse } from "csv-parse/sync";

type Row = { fecha: string; sucursal: string; producto: string; unidades: string; precio: string };

export type Kpis = {
  total: number;
  unidades: number;
  porSucursal: Record<string, number>;
  porProducto: Record<string, number>;
  participacionSucursal: Record<string, number>;
  participacionProducto: Record<string, number>;
  numSucursales: number;
  numProductos: number;
  numFilasExcluidas: number;
};

const Reporte = z.object({
  resumen: z.string(),
  hallazgos: z.array(z.string()),
  recomendaciones: z.array(z.string()),
});

export function calcularKpis(ruta: string) {
  const rows = parse(readFileSync(ruta), { columns: true, info: true, skip_empty_lines: true }) as unknown as { record: Row; info: { lines: number } }[];

  const kpis: Kpis = {
    total: 0,
    unidades: 0,
    porSucursal: {},
    porProducto: {},
    participacionSucursal: {},
    participacionProducto: {},
    numSucursales: 0,
    numProductos: 0,
    numFilasExcluidas: 0,
  };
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

  // Shares as percentages with one decimal, so the model never has to divide.
  // A share only makes sense with a positive total and no negative value; otherwise it stays empty, so the model has nothing to cite.
  const participaciones = (grupo: Record<string, number>) => {
    if (kpis.total <= 0 || Object.values(grupo).some((v) => v < 0)) return {};
    return Object.fromEntries(Object.entries(grupo).map(([k, v]) => [k, Math.round((v / kpis.total) * 1000) / 10]));
  };
  kpis.participacionSucursal = participaciones(kpis.porSucursal);
  kpis.participacionProducto = participaciones(kpis.porProducto);
  kpis.numSucursales = Object.keys(kpis.porSucursal).length;
  kpis.numProductos = Object.keys(kpis.porProducto).length;
  kpis.numFilasExcluidas = filasExcluidas.length;

  return { kpis, filasExcluidas };
}

export async function generarReporte(ruta: string) {
  const { kpis, filasExcluidas } = calcularKpis(ruta);

  const client = new Anthropic();
  const res = await client.messages.parse({
    model: "claude-opus-5-5",
    max_tokens: 16000,
    output_config: { effort: "low", format: zodOutputFormat(Reporte) },
    system: [
      "Eres analista de ventas de una pyme. Usa solo las cifras del JSON de KPIs; no calcules ni inventes otras.",
      "Copia cada cifra completa y exacta: no redondees ni abrevies (escribe $9.537.000, nunca 9,5 millones).",
      "Formato: miles con punto y decimales con coma (62,6%). Los porcentajes ya están en participacionSucursal y participacionProducto; si uno viene vacío, no des porcentajes de ese grupo.",
      "Escribe los nombres de sucursales y productos tal como aparecen en el JSON. No menciones fechas.",
    ].join("\n"),
    messages: [{ role: "user", content: `KPIs de la semana:\n${JSON.stringify(kpis)}` }],
  });
  if (res.stop_reason === "refusal") throw new Error("El modelo rechazó la solicitud");
  return { kpis, reporte: res.parsed_output, usage: res.usage, filasExcluidas };
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  console.log(JSON.stringify(await generarReporte(process.argv[2] ?? "data/ventas.csv"), null, 2));
}
