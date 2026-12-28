import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_KEY;

export const isConfigured = Boolean(url && key);

/** The browser's connection. What it may read or change is decided by the database rules. */
export const supabase = createClient(url || "http://localhost:54321", key || "not-set", {
  auth: { flowType: "pkce" },
});

type Result<T> = { data: T; error: { message: string } | null };

/** Unwrap a database reply, turning a refusal into a normal error. */
export function must<T>({ data, error }: Result<T>): NonNullable<T> {
  if (error) throw new Error(readable(error.message));
  return data as NonNullable<T>;
}

export async function rpc<T = unknown>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(readable(error.message));
  return data as T;
}

export function readable(message: string): string {
  if (/failed to fetch|networkerror|load failed/i.test(message)) return "No connection. Check your internet and try again.";
  if (/row-level security|permission denied/i.test(message)) return "You are not allowed to do that.";
  if (/check constraint/i.test(message)) return "One of the values isn't valid. Please check and try again.";
  return message;
}

export const errorText = (e: unknown) => (e instanceof Error ? readable(e.message) : "Something went wrong.");
