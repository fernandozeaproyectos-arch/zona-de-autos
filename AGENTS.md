<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Keep the replacement portal in src/portal and its content pages in TanStack file routes; the imported Python templates are reference material, not a deployable Python service.
- Store imported content in Lovable Cloud with original article IDs and asset URLs; public reads use column-scoped publishable access, editorial writes require verified admin roles.
- Assign editorial roles only from a service-controlled email allowlist after verified email ownership, never from client metadata.
- The user now requests RSS publication every 30 minutes, 24 hours a day, with no time window, prioritizing Mexico and then Latin America. Use rss-narrative.ts for the Glamour-style complete narrative workflow; rss-editorial.ts supplies optional structured fingerprints. Preserve names, figures, units, qualifiers, quotations and attribution. Reject insufficient, incomplete, ambiguous or out-of-scope articles. Do not use Lovable AI. Production activation requires explicit authorization and verification; see RSS-OPERACION.md. Do not claim a scheduler is operational before verifying a real scheduled run.
- Supply browser Cloud connection defines from build-time VITE settings with a publishable-only fallback in cloud-public-config.ts; deployments missing VITE settings must not break public reads or editorial sign-in.
- Scheduled RSS ingestion is accepted in src/server.ts with HTTP 202 and runs under the Worker ExecutionContext.waitUntil, because the scheduler's short HTTP timeout cancelled synchronous runs.
