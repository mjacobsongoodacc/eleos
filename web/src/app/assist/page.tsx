import type { Metadata } from "next";
import AgentAssist from "@/components/AgentAssist";

export const metadata: Metadata = {
  title: "Agent assist · Eleos",
};

export default function AssistPage() {
  return <AgentAssist />;
}
