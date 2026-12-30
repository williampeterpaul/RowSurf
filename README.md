<p align="center">
  <img src="src/renderer/public/icon.svg" alt="" width="72">
</p>

<h1 align="center">RowSurf</h1>

<p align="center">
  <strong>The open GTM spreadsheet for your desktop.</strong><br>
  Ask Claude Code for what you want to know, and watch the rows fill in.
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-blue.svg" alt="License: AGPL-3.0"></a>
</p>

<p align="center">
  <a href="#features">Features</a>
  ·
  <a href="https://github.com/williampeterpaul/RowSurf/releases/latest">Download</a>
  ·
  <a href="https://www.rowsurf.com/slack">Join our Slack community</a>
</p>

<p align="center">
  <img src=".github/assets/demo.gif" alt="Claude Code, in RowSurf's side panel, is asked what a table of companies sell and how well they fit. It adds a column for each answer, and the rows fill in.">
</p>

<p align="center"><strong>Works with</strong></p>

<p align="center">
  <img src="src/renderer/public/images/integrations/openai.svg" alt="OpenAI" title="OpenAI" height="28">
  <img src="src/renderer/public/images/integrations/claude.svg" alt="Claude" title="Claude" height="28">
  <img src="src/renderer/public/images/integrations/xai.svg" alt="xAI" title="xAI" height="28">
  <img src="src/renderer/public/images/integrations/gemini.svg" alt="Gemini" title="Gemini" height="28">
  <img src="src/renderer/public/images/integrations/typesafe.png" alt="TypeSafe" title="TypeSafe" height="28">
  <img src="src/renderer/public/images/integrations/treg.svg" alt="Treg" title="Treg" height="28">
  <img src="src/renderer/public/images/integrations/deepline.svg" alt="Deepline" title="Deepline" height="28">
  <img src="src/renderer/public/images/integrations/findymail.svg" alt="Findymail" title="Findymail" height="28">
  <img src="src/renderer/public/images/integrations/leadmagic.png" alt="LeadMagic" title="LeadMagic" height="28">
  <img src="src/renderer/public/images/integrations/prospeo.png" alt="Prospeo" title="Prospeo" height="28">
  <img src="src/renderer/public/images/integrations/blitz.png" alt="Blitz" title="Blitz" height="28">
  <img src="src/renderer/public/images/integrations/icypeas.png" alt="Icypeas" title="Icypeas" height="28">
  <img src="src/renderer/public/images/integrations/harvestapi.png" alt="HarvestAPI" title="HarvestAPI" height="28">
  <img src="src/renderer/public/images/integrations/serper.png" alt="Serper" title="Serper" height="28">
  <img src="src/renderer/public/images/integrations/millionverifier.png" alt="MillionVerifier" title="MillionVerifier" height="28">
  <img src="src/renderer/public/images/integrations/neverbounce.png" alt="NeverBounce" title="NeverBounce" height="28">
  <img src="src/renderer/public/images/integrations/bounceban.png" alt="BounceBan" title="BounceBan" height="28">
  <img src="src/renderer/public/images/integrations/hubspot.svg" alt="HubSpot" title="HubSpot" height="28">
  <img src="src/renderer/public/images/integrations/instantly.svg" alt="Instantly" title="Instantly" height="28">
  <img src="src/renderer/public/images/integrations/smartlead.png" alt="Smartlead" title="Smartlead" height="28">
  <img src="src/renderer/public/images/integrations/heyreach.png" alt="HeyReach" title="HeyReach" height="28">
  <img src="src/renderer/public/images/integrations/lemlist.png" alt="Lemlist" title="Lemlist" height="28">
  <img src="src/renderer/public/images/integrations/plusvibe.png" alt="PlusVibe" title="PlusVibe" height="28">
</p>

## Features

RowSurf is a spreadsheet whose columns can work out each row's value.

| Column       | What it does for each row                                                                 | Needs                                                    |
| ------------ | ----------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| **Research** | Answers a question from the row, or from a web search when the row isn't enough           | An OpenAI key                                            |
| **Generate** | Writes, summarizes or extracts from the row with an OpenAI, Claude, xAI or Gemini model   | That provider's key                                      |
| **Classify** | Answers yes or no, picks one of your options, or scores from 0 to 100                     | A TypeSafe key                                           |
| **Formula**  | Works out a value with a JavaScript expression                                            | Nothing, or an OpenAI key to write it from a description |
| **Enrich**   | Finds or verifies emails, phone numbers, people and companies with a data provider        | The provider's key                                       |
| **Send**     | Adds the row to HubSpot or an outreach campaign, or sends it to a webhook or any HTTP API | The service's key, if it has one                         |

- **Work with an agent.** The side panel opens your own Claude Code, Codex or Antigravity, already connected to your tables. It knows which table you have open and which rows you've selected, and can open, sort and filter tables, add columns, run them and read what they find.
- **Work with big tables.** Scrolling, searching and sorting stay quick at 100,000 rows.
- **Bring your own data.** Import CSV and XLSX files, and export to CSV.
- **Stay within limits.** Runs keep to each provider's rate limits.

## Get started

1. **[Download the latest release](https://github.com/williampeterpaul/RowSurf/releases/latest)** and install it. Under **Assets**, pick the file for your computer:

   | Computer                             | File                            |
   | ------------------------------------ | ------------------------------- |
   | Mac with Apple silicon (M1 or later) | `RowSurf-mac-arm64.dmg`         |
   | Mac with an Intel processor          | `RowSurf-mac-x64.dmg`           |
   | Windows                              | `RowSurf-win-x64.exe`           |
   | Windows on Arm                       | `RowSurf-win-arm64.exe`         |
   | Linux                                | `RowSurf-linux-x86_64.AppImage` |
   | Linux on Arm                         | `RowSurf-linux-arm64.AppImage`  |

2. Open **Integrations** and add a key for each provider you want to use.
3. Import a file, then add a column, or ask the agent in the side panel to.

If you don't have Claude Code, Codex or Antigravity, the side panel offers to install it, with its maker's own installer.

### Run it from source

You need [Node.js](https://nodejs.org) 22.12 or later. Clone this repository, then in its folder run:

```bash
npm ci
npm run dev
```

To build the app itself, run `npm run dist:mac`, `npm run dist:win` or `npm run dist:linux`, which writes it to `dist/`.

## Your data

- Your tables are in a SQLite database on your computer, and RowSurf has no account.
- When a column runs, what it reads from each row goes to that column's provider, and nowhere else.
- An agent sends what it reads to its own provider, under your account with them.
- API keys are encrypted in the database, and the key that opens them is protected by your system's secure storage. On Linux, that needs a keyring, such as GNOME Keyring.
- RowSurf sends anonymous usage data to [PostHog](https://posthog.com), such as when the app opens or which type of column runs, and never what's in your tables. It goes under a random ID, with the app's version and your operating system. PostHog adds your country and discards your IP address. To turn it off, open **Settings**, then **Preferences**. Running from source with `npm run dev` sends nothing.

## Built with

[Electron](https://www.electronjs.org), [React](https://react.dev), [SQLite](https://sqlite.org) through [Drizzle](https://orm.drizzle.team), [tRPC](https://trpc.io), [Mantine](https://mantine.dev) and [Glide Data Grid](https://github.com/glideapps/glide-data-grid).

## Contributing

Bug reports, ideas and pull requests are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md). To report a security problem, see [SECURITY.md](SECURITY.md).

## License

RowSurf is free software under the [GNU Affero General Public License v3.0](LICENSE). You can use, change and share it, at work included. If you share a changed version, or let others use one over a network, you have to offer them its source under the same license.

The license doesn't cover the RowSurf name and logo, or other companies' logos. See [ATTRIBUTIONS.md](ATTRIBUTIONS.md).
