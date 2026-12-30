# Security

## Report a problem

Please report security problems privately, through [GitHub's private reporting form](../../security/advisories/new). Don't open a public issue or pull request for one.

Say what an attacker could do, the steps to show it, and the version or commit you used. Use made-up data and keys.

## Versions

Only the latest release gets security fixes.

## What to look at

These parts of the app matter most:

- **API keys.** They are encrypted in the local database, with a secret kept in a file that the system's secure storage protects. On Linux, that needs a keyring, such as GNOME Keyring.
- **The local server.** The app listens on `127.0.0.1` for its own window and for agents, and both have to send a token.
- **Formulas.** They run in a sandbox that shouldn't reach the network, files or the rest of the app.
- **The window.** Its pages run without access to Node.js, and their content policy limits what they load.
- **Content from elsewhere,** such as an imported file, a web page or a provider's response, that gets past any of these.

## What isn't a vulnerability

- The agent panel runs Claude Code, Codex or Antigravity in your own shell with your own permissions, as they'd run in a terminal. That is by design, and so is running the agent's own installer when it's missing and you agree to it.
- Anything that needs someone to already control your user account.
- A problem in a dependency that RowSurf's use of it doesn't expose. Report it to that project.
