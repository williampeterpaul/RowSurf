# Contributing to RowSurf

Thanks for helping. This page covers how to report things, how to change the code, and what we ask of a pull request.

## Report a bug or suggest a feature

Search the [issues](../../issues) first, closed ones included, then open one with the template that fits. Leave API keys and people's real details out of what you paste.

Report security problems privately, as [SECURITY.md](SECURITY.md) says.

## Before you write code

- **Small fixes** can go straight to a pull request: a typo, a broken link, a bug with a clear cause.
- **Anything bigger** needs an issue first, so you don't spend time on something we can't merge. That covers new features, new integrations, new dependencies and changes to how the app looks.

## Set up

You need [Node.js](https://nodejs.org) 22.12 or later, on macOS, Windows or Linux.

```bash
npm ci
npm run dev
```

The app you run from source keeps its data apart from an installed one, so your own tables are safe. Edits to the interface show up as you save. After you edit `src/main` or `src/core`, stop the app and start it again.

[AGENTS.md](AGENTS.md) says how the code is laid out and the rules it follows. They apply to people as much as to agents.

## Check your change

CI runs these on every pull request:

```bash
npm run typecheck
npm run lint
npm run pretty:check
npm run build
```

`npm run build` runs the tests first. `npm test` runs them alone, and `npm run pretty` fixes the formatting.

Add a test when you fix a bug or change how the core behaves. Tests sit beside the file they cover and never call a real API.

## Using AI

AI tools are welcome here, and much of RowSurf was written with them. Two rules apply:

- **Understand what you submit.** If you can't explain what a change does and why without asking the tool, it isn't ready.
- **Say so.** Name the tool in the pull request, and what it did.

We close pull requests that break these rules. Write issues and replies yourself.

## Contributor License Agreement

You keep the copyright in what you contribute. By ticking the box in the pull request, you agree to the [Contributor License Agreement](CLA.md), which lets the project release your work under the AGPL and under other licenses too, commercial ones included. We can't merge a contribution without it.
