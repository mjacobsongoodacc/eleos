/**
 * The long-running Node server: the whole API plus the phone line (which needs WebSockets).
 * Vercel keeps using src/app.ts / src/index.ts and never loads this file.
 */
import { Hono } from "hono";
import { createNodeWebSocket } from "@hono/node-ws";
import { app } from "./app.js";
import { phoneRoutes } from "./phone/routes.js";
import { vapiRoutes, type vapiConfig } from "./phone/vapi.js";
import type { ChatFn } from "./phone/session.js";
import type { phoneConfig } from "./phone/twilio.js";

export function createServerApp(opts: { chat?: ChatFn; config?: typeof phoneConfig; vapi?: typeof vapiConfig } = {}) {
  const root = new Hono();
  const { injectWebSocket, upgradeWebSocket } = createNodeWebSocket({ app: root });
  root.route("/phone", phoneRoutes(upgradeWebSocket, opts));
  root.route("/vapi", vapiRoutes({ chat: opts.chat, config: opts.vapi }));
  root.route("/", app);
  return { root, injectWebSocket };
}
