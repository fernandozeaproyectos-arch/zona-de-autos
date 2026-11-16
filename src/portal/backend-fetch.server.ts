// Follow only redirects within this project's backend, never to an arbitrary host.
const publicBackendOrigin = "https://omssktdcsgqcewflrqty.supabase.co";
export async function backendFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const original = new URL(input);
  let target = original;
  for (let attempt = 0; attempt < 4; attempt++) {
    const response = await fetch(target.href, { ...init, redirect: "manual" });
    if (response.status < 300 || response.status >= 400) return response;
    const location = response.headers.get("location");
    if (!location) throw new Error("Backend redirect missing location");
    const next = new URL(location, target);
    if (
      next.protocol !== "https:" ||
      next.username ||
      next.password ||
      ![original.origin, publicBackendOrigin].includes(next.origin) ||
      next.pathname.replace(/\/$/, "") !== original.pathname.replace(/\/$/, "")
    )
      throw new Error("Backend redirect blocked by origin policy");
    if (![307, 308].includes(response.status) && !["GET", "HEAD"].includes(init.method ?? "GET"))
      throw new Error("Backend redirect would change write semantics");
    // Never let a redirect discard a row filter or a result limit.
    next.search = original.search;
    await response.body?.cancel();
    target = next;
  }
  throw new Error("Backend redirect limit exceeded");
}
