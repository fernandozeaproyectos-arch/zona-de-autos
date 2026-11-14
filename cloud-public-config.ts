// Only public connection settings belong here. Never add server credentials.
const publicConnection = {
  VITE_SUPABASE_URL: "https://omssktdcsgqcewflrqty.supabase.co",
  VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_aHWRGkSfn9GWscI7uZv6Vw_BIlIPNur",
};

// Keep the browser configured even when deployment omits the VITE_* variables.
// Explicit environment values still win, including isolated preview backends.
export function cloudPublicDefines(env: Record<string, string | undefined>) {
  return Object.fromEntries(
    Object.entries(publicConnection).map(([name, fallback]) => [
      `import.meta.env.${name}`,
      JSON.stringify(env[name]?.trim() || fallback),
    ]),
  );
}
