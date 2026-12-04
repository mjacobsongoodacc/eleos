import { serve } from "@hono/node-server";
import { config } from "./config.js";
import { createServerApp } from "./server.js";
import { phoneConfig } from "./phone/twilio.js";

const { root, injectWebSocket } = createServerApp();

const server = serve({ fetch: root.fetch, port: config.port }, ({ port }) => {
  console.log(`Medicare guide API on http://localhost:${port}/api  (provider: ${config.provider}, model: ${config.model})`);
  const phone = phoneConfig.authToken ? "on" : phoneConfig.allowUnsigned ? "on, UNSIGNED (local testing only)" : "off (set TWILIO_AUTH_TOKEN)";
  const base = phoneConfig.publicUrl || `http://localhost:${port}`;
  console.log(`Phone line ${phone}: Twilio webhook ${base}/phone/incoming (ConversationRelay) or ${base}/phone/basic (trial accounts)`);
});
injectWebSocket(server);
