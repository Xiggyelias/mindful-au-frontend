import { createClient } from "@supabase/supabase-js";
import type { Database } from "./types";

const SUPABASE_URL = String(import.meta.env.VITE_SUPABASE_URL ?? "").trim();
const SUPABASE_PUBLISHABLE_KEY = String(
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? ""
).trim();

type BroadcastPayload = {
  type: "broadcast";
  event: string;
  payload?: unknown;
};

type ChannelStatus = "SUBSCRIBED" | "CHANNEL_ERROR" | "TIMED_OUT" | "CLOSED";

type ChannelConfig = {
  config?: {
    broadcast?: { self?: boolean; ack?: boolean };
    presence?: { key?: string };
    private?: boolean;
  };
};

type RealtimeChannelLike = {
  on: (
    type: "broadcast" | "presence" | "postgres_changes",
    filter: Record<string, any>,
    callback: (payload: any) => void
  ) => RealtimeChannelLike;
  subscribe: (callback?: (status: ChannelStatus) => void) => RealtimeChannelLike;
  send: (payload: BroadcastPayload) => Promise<unknown>;
  unsubscribe: () => any;
  /** Presence — used by the spatial lounge to sync avatar positions. */
  track: (payload: Record<string, any>) => Promise<unknown>;
  untrack: () => Promise<unknown>;
  presenceState: <T = Record<string, any>>() => Record<string, T[]>;
};

type SupabaseLike = {
  channel: (name: string, opts?: ChannelConfig) => RealtimeChannelLike;
  removeChannel: (channel: RealtimeChannelLike) => any;
};

/**
 * Offline stand-in used when Realtime credentials are absent.
 *
 * Every method a caller might reach — presence included — has to exist here. The spatial
 * lounge calls `track()` straight from its `subscribe()` callback, so a missing method
 * would throw inside Realtime's own callback and tear the lounge down instead of letting
 * it fall back to the LiveKit data channel for position sync.
 */
const createDisabledSupabaseClient = (reason: string): SupabaseLike => {
  const makeChannel = (): RealtimeChannelLike => {
    const channel: RealtimeChannelLike = {
      on: () => channel,
      subscribe: (callback?: (status: ChannelStatus) => void) => {
        if (callback) {
          queueMicrotask(() => callback("CHANNEL_ERROR"));
        }
        return channel;
      },
      send: async () => {
        throw new Error(reason);
      },
      unsubscribe: () => undefined,
      track: async () => ({ status: "error", reason }),
      untrack: async () => ({ status: "error", reason }),
      presenceState: () => ({}),
    };

    return channel;
  };

  return {
    channel: () => makeChannel(),
    removeChannel: () => undefined,
  };
};

export const supabase: SupabaseLike =
  SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY
    ? (createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
        auth: {
          storage: localStorage,
          persistSession: true,
          autoRefreshToken: true,
        },
      }) as unknown as SupabaseLike)
    : createDisabledSupabaseClient(
        "Supabase Realtime is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to enable video calls."
      );