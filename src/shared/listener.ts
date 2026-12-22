/** The core's one HTTP listener, on this computer: on any free port, or in dev on a fixed one, which a page in a browser opens too. It serves MCP, and the window's socket at `path`. */
export const listener = { dev: 3004, path: '/api/port' };
