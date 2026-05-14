import Anthropic from "npm:@anthropic-ai/sdk";
import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";
import { createTrip, loadTrip, appendMessage, loadMessages } from "./db.ts";
import { TOOL_DEFINITIONS, executeTool } from "./tools.ts";
import { buildSystemPrompt } from "./prompt.ts";

const MODEL = Deno.env.get("VOYAGE_MODEL") || "claude-opus-4-6";
const MAX_TOOL_ROUNDS = 10;

interface AgentInput {
  supabase: SupabaseClient;
  tripId: string | null;
  message: string;
}

interface AgentResult {
  trip_id: string;
  reply: string;
  status: string;
  trip_data: Record<string, unknown>;
}

export async function runAgent({ supabase, tripId, message }: AgentInput): Promise<AgentResult> {
  // Create trip if new
  let trip = tripId ? await loadTrip(supabase, tripId) : null;
  if (!trip) {
    trip = await createTrip(supabase);
  }

  // Load conversation history and append new user message
  const history = await loadMessages(supabase, trip.id);
  await appendMessage(supabase, trip.id, "user", message);

  // Build messages array for Anthropic
  const messages: Anthropic.MessageParam[] = [
    ...history.map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content as Anthropic.ContentBlock[],
    })),
    { role: "user", content: message },
  ];

  const client = new Anthropic({ apiKey: Deno.env.get("AI_API_KEY") });
  let reply = "";
  let rounds = 0;

  while (rounds < MAX_TOOL_ROUNDS) {
    rounds++;

    const response = await client.messages.create({
      model: MODEL,
      max_tokens: 4096,
      system: buildSystemPrompt(),
      tools: TOOL_DEFINITIONS as Anthropic.Tool[],
      messages,
    });

    // Collect text and tool calls
    const toolCalls: Anthropic.ToolUseBlock[] = [];
    for (const block of response.content) {
      if (block.type === "text") reply = block.text;
      if (block.type === "tool_use") toolCalls.push(block);
    }

    messages.push({ role: "assistant", content: response.content });

    if (response.stop_reason === "end_turn" || toolCalls.length === 0) break;

    // Execute all tool calls
    const toolResults: Anthropic.ToolResultBlockParam[] = await Promise.all(
      toolCalls.map(async (tc) => ({
        type: "tool_result" as const,
        tool_use_id: tc.id,
        content: await executeTool(tc.name, tc.input as Record<string, unknown>, supabase),
      })),
    );

    messages.push({ role: "user", content: toolResults });
  }

  // Persist assistant reply
  await appendMessage(supabase, trip.id, "assistant", reply);

  // Reload fresh trip state after any tool saves
  const updatedTrip = await loadTrip(supabase, trip.id);

  return {
    trip_id: trip.id,
    reply,
    status: updatedTrip?.status ?? trip.status,
    trip_data: updatedTrip?.trip_data ?? trip.trip_data,
  };
}
