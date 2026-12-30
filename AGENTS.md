# Guide to the code

For coding agents, and for people new to the code. RowSurf is an Electron app: a spreadsheet whose columns work out each row's value.

## Commands

- `npm run dev` opens the app from source. It reloads the interface on save; restart it after editing `src/main` or `src/core`.
- `npm run typecheck`, `npm run lint` and `npm run pretty:check` check the code, and `npm run pretty` formats it.
- `npm test` runs every test. `npx vitest run src/core/services/rows.test.ts` runs one file.
- `npm run knip` finds unused files, exports and dependencies.
- `npm run migration` writes the SQL for a change to the database schema. Never edit the migrations by hand.

## Layout

- `src/main`: Electron's main process. The window, the menu and the agents' terminals.
- `src/preload`: the few functions the window gets from main.
- `src/core`: a process of its own that owns the database, runs columns and serves the window and the agents.
  - `services`: what the window and the agents can do, with a schema for each input.
  - `records`: reads and writes to the database. Each table in the app has a SQL table of its own, in `records/rows`.
  - `engine`: queues and runs cells, within each provider's limits.
  - `fields/runners`: how each type of column works out a value.
  - `vendors`: a client for each provider's API. `enrichments` and `actions` call them.
  - `agent`: the MCP server and its tools.
- `src/renderer`: the React interface. The grid draws on a canvas.
- `src/shared`: types, schemas and rules that both sides use.

ESLint enforces who may import what: the window takes only types from the core, the core never imports Electron, and `src/shared` imports from neither.

## Conventions

- Match the files beside the one you edit. Reuse a name the code already has for the same thing.
- Use short, plain names that say what a value is. A module exports one object with short members, as `keys.integration` does.
- Write the least code that does the job. Inline a helper used once, and leave out checks for what can't happen.
- Pin new dependencies to an exact version, and avoid adding one for something small.
- Put a test beside the file it covers, and never call a real API from it.

## Adding a provider

- Give it a client in `src/core/vendors/<name>` with one method per endpoint, named from the endpoint's path. Follow the provider's own documentation and link it in the pull request.
- Give its columns their own schema in `src/shared`, handler in `src/core`, and editor in `src/renderer`, even when they look like another provider's.
- An AI provider needs no column: put its client in `src/core/ai/<name>` and its models in `src/shared/fields/models.ts`, for Generate columns to call.
- Add it to `src/shared/registries/integrations/integrations.json` with its rate limits and logo.

## Care

- Never print, log or commit API keys, and never read a real user's database.
- Columns that enrich or send spend money or reach real people. Test them against a stand-in.
