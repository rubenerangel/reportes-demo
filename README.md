# reportes-demo

Sales-report demo for small businesses. It reads a sales CSV, computes the KPIs in code, and asks Claude to write only the narrative (summary, findings and recommendations) through structured outputs. The core invariant is that **every number in the narrative must come from the KPIs computed in code**: the model never calculates, and an eval checks the figures it cites.

Identifiers, CSV columns, prompts and commit messages are in Spanish because the product targets small businesses in Latin America and Spain.

## Requirements and setup

- Node.js 22 or later (the Anthropic SDK supports non-EOL Node.js versions from 20 LTS on, and Node.js 20 is end-of-life).
- `ANTHROPIC_API_KEY` set in the environment, only for the commands that call the API.

```sh
npm install
mkdir -p out   # reports are written here; the folder is gitignored
```

There is no build step: the TypeScript files run directly with `tsx`.

## Usage

| Command | What it does | Calls the Claude API |
| --- | --- | --- |
| `npx tsx src/report.ts > out/report.json` | Generates the report as JSON | Yes, one call per CSV |
| `npx tsx src/eval-numbers.ts` | Checks the figures in `out/report.json`; exits with 1 on failure | No |
| `npx tsx src/run-evals.ts` | Generates and checks a report for every `evals/cases/*.csv`; exits with 1 if any case fails or none is found | Yes, one call per case |
| `npx tsc` | Typechecks the project | No |

`src/report.ts` reads `data/ventas.csv` by default. To use another file, pass its path:

```sh
npx tsx src/report.ts evals/cases/devoluciones.csv > out/report.json
```

## CSV contract

The header must be `fecha,sucursal,producto,unidades,precio` (date, branch, product, units, unit price). Sales are `unidades * precio`.

- **Returns** are rows with negative `unidades`, and they subtract from the totals.
- **Incomplete rows**, with an empty or non-numeric `unidades` or `precio`, are left out of the KPIs and listed in `filasExcluidas` with their line number and the reason.
- **Empty lines** are skipped, but a line containing only whitespace makes the parse fail.

Percentage shares are left empty for a group (branches or products) when the total is not positive or any value in the group is negative, because they would be meaningless.

### Example

This is what `calcularKpis` in `src/report.ts` returns for `data/ventas.csv`, without calling the API. The model receives the `kpis` object, not the CSV.

```json
{
  "kpis": {
    "total": 9537000,
    "unidades": 333,
    "porSucursal": {
      "Laureles": 5972000,
      "Envigado": 3565000
    },
    "porProducto": {
      "Cemento 50kg": 4160000,
      "Varilla 1/2": 3330000,
      "Pintura galón": 2047000
    },
    "participacionSucursal": {
      "Laureles": 62.6,
      "Envigado": 37.4
    },
    "participacionProducto": {
      "Cemento 50kg": 43.6,
      "Varilla 1/2": 34.9,
      "Pintura galón": 21.5
    },
    "numSucursales": 2,
    "numProductos": 3,
    "numFilasExcluidas": 0
  },
  "filasExcluidas": []
}
```

## Evals

`revisarCifras` in `src/eval-numbers.ts` extracts every number from the narrative, after removing branch and product names (they may hold digits, like `Cemento 50kg`), and fails if any of them is not a value in the KPIs.

It is strict on purpose. The prompt asks for exact figures in Spanish format (`$9.537.000`, `62,6%`), so a rounded or abbreviated figure such as "63%" or "9,5 millones" counts as a failure. An exact match keeps the check deterministic, with no tolerance to tune.

The cases in `evals/cases/` cover a normal week (`base`), returns (`devoluciones`) and empty cells (`celdas-vacias`).

### Known limitations

- The eval only checks that each cited number exists in the KPIs. A correct figure attributed to the wrong branch or product passes, and so does a narrative with no numbers.
- Cases have no expected values, so KPIs that were computed wrongly would also pass.
- English-style decimals and dates fail: "62.6" is read as 626.
- A name with digits is only removed when it is written as in the CSV, ignoring case.
- No case has an empty share group, so the prompt rule that forbids percentages in that situation has not been tested against the model.

## License

[MIT](LICENSE)
