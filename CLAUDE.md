# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Sales-report demo for small businesses: read a sales CSV, compute KPIs in code, and let Claude write only the narrative (summary, findings, recommendations) through structured outputs. Node + TypeScript (ESM), run directly with `tsx`, no build step.

## Commands

```zsh
npx tsx src/report.ts [ruta] > out/report.json  # ruta defaults to data/ventas.csv; calls the Claude API; needs ANTHROPIC_API_KEY in the environment
npx tsx src/eval-numbers.ts               # checks out/report.json; exit 1 on failure
npx tsx src/run-evals.ts                  # runs every evals/cases/*.csv through the API (one call per case); exit 1 if any case fails or none is found
npx tsc                                   # typecheck
```

There is no test runner, linter or npm script. `out/` is gitignored. Scripts must be run with the `.ts` extension: the "run as script" guard resolves `process.argv[1]` with `realpathSync`.

## Architecture

The core invariant: **every number in the narrative must come from the KPIs computed in code.** The model never calculates.

- `src/report.ts` exports `calcularKpis(ruta)`, which parses the CSV with `csv-parse` and returns `{ kpis, filasExcluidas }` without calling the API, and `generarReporte(ruta)`, which calls it and then `client.messages.parse` with a Zod schema via `zodOutputFormat`. `kpis` (type `Kpis`) holds `total`, `unidades`, `porSucursal` and `porProducto` (sales = `unidades * precio`), the shares `participacionSucursal` and `participacionProducto` (percent, one decimal) and the counts `numSucursales`, `numProductos` and `numFilasExcluidas`. A group's shares stay empty (`{}`) when the total is not positive or any value in the group is negative, because the percentage would be meaningless. `generarReporte` returns `{ kpis, reporte, usage, filasExcluidas }`; run as a script, it prints that as JSON to stdout. Importing the module does not call the API.
- `src/eval-numbers.ts` exports `revisarCifras(kpis, reporte)`. It removes branch and product names from the narrative (they may hold digits, like `Cemento 50kg`), extracts every remaining number with its sign, reads it in Spanish format (dot for thousands, comma for decimals) and returns `{ revisados, fallos }` with the ones that are not a value anywhere in `kpis`. The system prompt in `report.ts` asks for exact figures in that format, so the two must change together. Run as a script, it checks `out/report.json`, so changes to the output of `report.ts` must keep it in sync.
- `src/run-evals.ts` runs `generarReporte` on each `evals/cases/*.csv` in order, one at a time, checks it with `revisarCifras` and prints one line per case. A case that throws or returns no report counts as a failure and the run continues.
- `evals/cases/*.csv` are eval inputs (`base`, `devoluciones` with negative units, `celdas-vacias` with empty cells).

Relative imports use the `.js` extension (`./report.js`), as `module: nodenext` requires; `./report.ts` fails typecheck with TS5097.

CSV contract: header `fecha,sucursal,producto,unidades,precio`. Negative `unidades` are returns and must subtract. Rows with empty or non-numeric `unidades` or `precio` are excluded from the KPIs and listed in `filasExcluidas` with file line number and reason. Empty lines are skipped; whitespace-only lines still fail the parse.

## Known gaps

- `revisarCifras` is strict by design: rounded or abbreviated figures ("63%", "9,5 millones"), English-style decimals ("62.6" reads as 626) and dates fail. A name with digits is only removed when written as in the CSV (case is ignored).
- No eval case has an empty share group (all values are positive), so the prompt line that forbids percentages in that situation has not been exercised against the model.
- The runner only checks that cited numbers are KPIs: it has no expected values per case, so wrongly computed KPIs pass, and a narrative with no numbers passes.

## Conventions

- Domain identifiers, CSV columns, prompts and model output are in Spanish (`kpis.porSucursal`, `Reporte`). Keep that style in existing code.
- Commits: Conventional Commits with the type prefix in English and the description in Spanish, because the product targets Latin America and Spain (for example `feat: recibir la ruta del CSV como argumento`).
- `README.md` is in English; its commands must match the Commands section of this file.
