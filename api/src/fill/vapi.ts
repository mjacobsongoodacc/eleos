/**
 * Pulls a call's transcript from Vapi (the call is already stored on Vapi's side), so a recorded call can
 * be turned into a filled form. Uses VAPI_API_KEY from api/.env. Nothing is saved here.
 */
const VAPI = "https://api.vapi.ai";

type VapiMsg = { role?: string; message?: string; content?: string };
type VapiCall = {
  id: string;
  createdAt?: string;
  transcript?: string;
  artifact?: { transcript?: string; messages?: VapiMsg[] };
  messages?: VapiMsg[];
};

async function get<T>(path: string, key: string): Promise<T> {
  const res = await fetch(`${VAPI}${path}`, { headers: { Authorization: `Bearer ${key}` } });
  if (!res.ok) throw new Error(`Vapi ${path.split("?")[0]} answered ${res.status}`);
  return (await res.json()) as T;
}

/** Turn Vapi's message list into "Rep:/Caller:" lines; fall back to its plain transcript. */
export function transcriptOf(call: VapiCall): string {
  const msgs = call.artifact?.messages ?? call.messages ?? [];
  const lines = msgs
    .filter((m) => m.role === "user" || m.role === "bot" || m.role === "assistant")
    .map((m) => `${m.role === "user" ? "Caller" : "Rep"}: ${(m.message ?? m.content ?? "").trim()}`)
    .filter((l) => !l.endsWith(": "));
  if (lines.length) return lines.join("\n");
  return (call.artifact?.transcript ?? call.transcript ?? "").replace(/^AI:/gm, "Rep:").replace(/^User:/gm, "Caller:");
}

/** id = a Vapi call id, or "latest" for the most recent call on the account. */
export async function vapiTranscript(id: string, key = process.env.VAPI_API_KEY || ""): Promise<{ id: string; transcript: string }> {
  if (!key) throw new Error("Set VAPI_API_KEY in api/.env");
  let call: VapiCall;
  if (id === "latest") {
    const list = await get<VapiCall[]>("/call?limit=1", key);
    if (!list.length) throw new Error("No calls on this Vapi account yet");
    call = await get<VapiCall>(`/call/${encodeURIComponent(list[0].id)}`, key);
  } else {
    call = await get<VapiCall>(`/call/${encodeURIComponent(id)}`, key);
  }
  const transcript = transcriptOf(call);
  if (!transcript.trim()) throw new Error("That call has no transcript yet (it may still be in progress)");
  return { id: call.id, transcript };
}
