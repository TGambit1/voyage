import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";

export interface Trip {
  id: string;
  status: string;
  trip_data: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface TripMessage {
  id: string;
  trip_id: string;
  role: "user" | "assistant";
  content: unknown;
  created_at: string;
}

export async function createTrip(supabase: SupabaseClient): Promise<Trip> {
  const { data, error } = await supabase
    .from("trips")
    .insert({ status: "intake", trip_data: {} })
    .select()
    .single();
  if (error) throw new Error(`createTrip: ${error.message}`);
  return data as Trip;
}

export async function loadTrip(supabase: SupabaseClient, tripId: string): Promise<Trip | null> {
  const { data, error } = await supabase
    .from("trips")
    .select("*")
    .eq("id", tripId)
    .single();
  if (error) return null;
  return data as Trip;
}

export async function saveTrip(
  supabase: SupabaseClient,
  tripId: string,
  updates: { status?: string; trip_data?: Record<string, unknown> },
): Promise<void> {
  const { error } = await supabase
    .from("trips")
    .update(updates)
    .eq("id", tripId);
  if (error) throw new Error(`saveTrip: ${error.message}`);
}

export async function loadMessages(
  supabase: SupabaseClient,
  tripId: string,
): Promise<TripMessage[]> {
  const { data, error } = await supabase
    .from("trip_messages")
    .select("*")
    .eq("trip_id", tripId)
    .order("created_at", { ascending: true });
  if (error) throw new Error(`loadMessages: ${error.message}`);
  return (data ?? []) as TripMessage[];
}

export async function appendMessage(
  supabase: SupabaseClient,
  tripId: string,
  role: "user" | "assistant",
  content: unknown,
): Promise<void> {
  const { error } = await supabase
    .from("trip_messages")
    .insert({ trip_id: tripId, role, content });
  if (error) throw new Error(`appendMessage: ${error.message}`);
}
