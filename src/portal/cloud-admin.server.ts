import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { backendFetch } from "./backend-fetch.server";

export function cloudAdmin() {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!url || !key) throw new Error("Lovable Cloud backend unavailable");
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (input, init) => {
        const headers = new Headers(init?.headers);
        headers.set("apikey", key);
        if (key.startsWith("sb_")) headers.delete("authorization");
        const target =
          typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
        return backendFetch(target, { ...init, headers });
      },
    },
  });
}
