import type { AuthenticationCreds, AuthenticationState, SignalDataTypeMap } from "@whiskeysockets/baileys";
import { initAuthCreds, BufferJSON, proto } from "@whiskeysockets/baileys";
import { supabase } from "./supabase.js";

type AuthRow = { key: string; value: unknown };

async function readAll(): Promise<Map<string, unknown>> {
  const { data, error } = await supabase.from("baileys_auth").select("key, value");
  if (error) throw error;
  const map = new Map<string, unknown>();
  for (const row of (data || []) as AuthRow[]) {
    map.set(row.key, row.value);
  }
  return map;
}

async function writeKey(key: string, value: unknown): Promise<void> {
  const { error } = await supabase.from("baileys_auth").upsert({
    key,
    value,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}

async function removeKey(key: string): Promise<void> {
  const { error } = await supabase.from("baileys_auth").delete().eq("key", key);
  if (error) throw error;
}

/**
 * Auth state persistido en Supabase para que el cron pueda
 * conectar → enviar → desconectar sin perder la sesión.
 */
export async function useSupabaseAuthState(): Promise<{
  state: AuthenticationState;
  saveCreds: () => Promise<void>;
  clearAuth: () => Promise<void>;
}> {
  const store = await readAll();

  const credsValue = store.get("creds");
  const creds: AuthenticationCreds = credsValue
    ? (JSON.parse(JSON.stringify(credsValue), BufferJSON.reviver) as AuthenticationCreds)
    : initAuthCreds();

  const state: AuthenticationState = {
    creds,
    keys: {
      get: async (type, ids) => {
        const data: { [id: string]: SignalDataTypeMap[typeof type] } = {};
        for (const id of ids) {
          const raw = store.get(`${type}-${id}`);
          if (!raw) continue;
          let value = JSON.parse(JSON.stringify(raw), BufferJSON.reviver);
          if (type === "app-state-sync-key" && value) {
            value = proto.Message.AppStateSyncKeyData.fromObject(value);
          }
          data[id] = value;
        }
        return data;
      },
      set: async (data) => {
        for (const category of Object.keys(data) as (keyof typeof data)[]) {
          const entries = data[category];
          if (!entries) continue;
          for (const id of Object.keys(entries)) {
            const value = entries[id];
            const key = `${category}-${id}`;
            if (value) {
              const serialized = JSON.parse(JSON.stringify(value, BufferJSON.replacer));
              store.set(key, serialized);
              await writeKey(key, serialized);
            } else {
              store.delete(key);
              await removeKey(key);
            }
          }
        }
      },
    },
  };

  return {
    state,
    saveCreds: async () => {
      const serialized = JSON.parse(JSON.stringify(creds, BufferJSON.replacer));
      store.set("creds", serialized);
      await writeKey("creds", serialized);
    },
    clearAuth: async () => {
      const { error } = await supabase.from("baileys_auth").delete().neq("key", "");
      if (error) throw error;
      store.clear();
      await supabase
        .from("baileys_meta")
        .upsert({ id: 1, linked: false, updated_at: new Date().toISOString() });
    },
  };
}
