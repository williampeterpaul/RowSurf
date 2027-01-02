import os from 'os';

import type { Agent } from '@/preload';

type Shell = {
  /** Each agent's own installer. Codex's would end by offering to start Codex, without RowSurf's server. */
  installers: Record<Agent, string>;
  /** What each agent opens with. Claude Code would ask before it uses the folder's MCP server, and look for its Chrome extension in the browsers' folders, which macOS blocks with a warning that names RowSurf. Codex takes the MCP server as flags, since it reads a folder's own config only once the folder is trusted. Antigravity's settings can have it join a server that terminals share, which outlives the tab. */
  commands: Record<Agent, string>;
  /** Antigravity's hooks, which it takes only from a file. Its SessionStart leaves out a session that's resumed, so the hook runs as each turn ends too. */
  hooks: string;
  /** Runs an agent in the user's shell, asking to install it first if it's missing, and leaves the shell open after it. */
  open: (
    agent: Agent,
    args: string
  ) => {
    file: string;
    args: string[];
    env: NodeJS.ProcessEnv;
  };
};

/** Runs as an agent starts, resumes or clears a session, and keeps what it's told of it in the tab's file. Quoted for JSON and TOML alike. */
const hook = JSON.stringify('cat > "$ROWSURF_SESSION"');

/** What a program needs to reach a Linux desktop, as an agent does to open the browser for its sign-in. */
const desktop = [
  'DBUS_SESSION_BUS_ADDRESS',
  'DISPLAY',
  'WAYLAND_DISPLAY',
  'XAUTHORITY',
  'XDG_CURRENT_DESKTOP',
  'XDG_RUNTIME_DIR'
];

/** The user's login shell, on macOS and Linux. */
const unix: Shell = {
  installers: {
    claude: 'curl -fsSL https://claude.ai/install.sh | bash',
    codex:
      'curl -fsSL https://chatgpt.com/codex/install.sh | CODEX_NON_INTERACTIVE=1 sh',
    agy: 'curl -fsSL https://antigravity.google/cli/install.sh | bash',
    opencode: 'curl -fsSL https://opencode.ai/v2/install | bash'
  },
  commands: {
    claude: `claude --no-chrome --settings '{"enabledMcpjsonServers":["rowsurf"],"hooks":{"SessionStart":[{"hooks":[{"type":"command","command":${hook}}]}]}}'`,
    codex: `codex -c "mcp_servers.rowsurf.url=$ROWSURF_MCP_URL" -c mcp_servers.rowsurf.bearer_token_env_var=ROWSURF_MCP_TOKEN -c 'hooks.SessionStart=[{hooks=[{type="command",command=${hook}}]}]'`,
    agy: 'agy --no-server',
    opencode: 'opencode'
  },
  hooks: `{"rowsurf":{"SessionStart":[{"command":${hook}}],"Stop":[{"command":${hook}}]}}`,
  open: (agent, args) => {
    const user = os.userInfo();
    const file = user.shell ?? '/bin/zsh';

    return {
      file,
      args: [
        '-ilc',
        [
          // Where the installers put the agents, which a new computer's shell leaves out of PATH.
          'export PATH="$PATH:$HOME/.local/bin:$HOME/.opencode/bin"',
          // Bash asks, so the line works in any shell.
          `command -v ${agent} >/dev/null || bash -c 'read -rp "Install ${agent} now? It can take a few minutes. [y/N] " answer; [[ $answer == [Yy]* ]] && ${unix.installers[agent]}' && ${unix.commands[agent]} ${args}`,
          'exec "$SHELL" -l'
        ].join('; ')
      ],
      env: {
        ...Object.fromEntries(
          Object.entries(process.env).filter(([name]) => desktop.includes(name))
        ),
        HOME: user.homedir,
        USER: user.username,
        LOGNAME: user.username,
        SHELL: file,
        PATH: '/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin',
        LANG: 'en_US.UTF-8',
        TMPDIR: os.tmpdir()
      }
    };
  }
};

/** The hook for PowerShell, read as UTF-8, which PowerShell's own pipes don't. It has no spaces or quotes, for the commands below. */
const hookWindows =
  '[IO.File]::WriteAllText($env:ROWSURF_SESSION,[IO.StreamReader]::new([Console]::OpenStandardInput()).ReadToEnd())';

/**
 * Windows PowerShell, which every Windows has. It splits a program's argument at a space inside double quotes, and drops
 * the quotes unless they're escaped, so Claude Code's JSON has no spaces and Codex's TOML has single quotes. Claude Code
 * runs its hook in PowerShell, and the others in cmd.
 */
const windows: Shell = {
  installers: {
    claude: 'irm https://claude.ai/install.ps1 | iex',
    codex:
      '$env:CODEX_NON_INTERACTIVE=1; irm https://chatgpt.com/codex/install.ps1 | iex',
    agy: 'irm https://antigravity.google/cli/install.ps1 | iex',
    opencode: 'winget install --id Anomaly.OpenCode --exact'
  },
  commands: {
    claude: `claude --no-chrome --settings '${`{"enabledMcpjsonServers":["rowsurf"],"hooks":{"SessionStart":[{"hooks":[{"type":"command","shell":"powershell","command":"${hookWindows}"}]}]}}`.replaceAll(
      '"',
      '\\"'
    )}'`,
    codex: `codex -c "mcp_servers.rowsurf.url=$env:ROWSURF_MCP_URL" -c mcp_servers.rowsurf.bearer_token_env_var=ROWSURF_MCP_TOKEN -c 'hooks.SessionStart=[{hooks=[{type=''command'',command=''powershell -NoProfile -Command ${hookWindows}''}]}]'`,
    agy: 'agy --no-server',
    opencode: 'opencode'
  },
  hooks: `{"rowsurf":{"SessionStart":[{"command":"powershell -NoProfile -Command ${hookWindows}"}],"Stop":[{"command":"powershell -NoProfile -Command ${hookWindows}"}]}}`,
  open: (agent, args) => ({
    file: 'powershell.exe',
    args: [
      '-NoLogo',
      '-NoExit',
      // npm installs an agent as a script of its own, which Windows runs none of by default.
      '-ExecutionPolicy',
      'RemoteSigned',
      '-Command',
      [
        // Where the installers put the agents, which Windows adds to Path only for apps opened later.
        '$env:Path += ";$HOME\\.local\\bin;$env:LOCALAPPDATA\\Programs\\OpenAI\\Codex\\bin;$env:LOCALAPPDATA\\agy\\bin;$env:LOCALAPPDATA\\Microsoft\\WinGet\\Links"',
        `if (!(Get-Command ${agent} -ErrorAction Ignore)) { if ((Read-Host 'Install ${agent} now? It can take a few minutes. [y/N]') -notlike 'y*') { return }; powershell -NoProfile -Command '${windows.installers[agent]}' }`,
        `${windows.commands[agent]} ${args}`
      ].join('; ')
    ],
    env: process.env
  })
};

export const shell = process.platform === 'win32' ? windows : unix;
