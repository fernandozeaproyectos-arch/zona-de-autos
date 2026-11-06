import { createStart, createCsrfMiddleware, createMiddleware } from "@tanstack/react-start";

import { renderErrorPage } from "./lib/error-page";
import { attachSupabaseAuth } from "@/integrations/supabase/auth-attacher";

const errorMiddleware = createMiddleware().server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    if (error != null && typeof error === "object" && "statusCode" in error) {
      throw error;
    }
    console.error(error);
    return new Response(renderErrorPage(), {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
});

// Start installs this automatically when src/start.ts is absent; defining the
// file opts out, so re-add it explicitly to keep server functions protected
// from cross-site requests.
const csrfMiddleware = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === "serverFn",
});

// Attaching an optional Cloud session must not make public pages depend on an
// unconfigured provider. Protected services still enforce their own server auth.
const supabaseConfigured =
  Boolean(
    import.meta.env["VITE_SUPABASE_URL"] ||
    (typeof process !== "undefined" && process.env["SUPABASE_URL"]),
  ) &&
  Boolean(
    import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ||
    (typeof process !== "undefined" && process.env["SUPABASE_PUBLISHABLE_KEY"]),
  );

export const startInstance = createStart(() => ({
  functionMiddleware: supabaseConfigured ? [attachSupabaseAuth] : [],
  requestMiddleware: [errorMiddleware, csrfMiddleware],
}));
