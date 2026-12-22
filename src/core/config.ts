/** What main gives the core as it starts: the database, its listener's port, or 0 for any free one, the tokens the window's pages and MCP's clients send, the cipher's secret, and in dev the origin of Vite's server, whose pages open the window's socket without the token. */
export type Config = {
  database: string;
  port: number;
  tokens: { socket: string; mcp: string };
  secret: string;
  origin?: string;
};

/** Set from main's first message, before the core boots. */
export const config = {} as Config;
