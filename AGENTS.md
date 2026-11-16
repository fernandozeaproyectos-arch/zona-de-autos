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
- News is drafted and published from Codex with source attribution, a lead, readable paragraphs, useful section headings and checked cover images. RSS and automatic Lovable AI generation are disabled by user instruction. Do not claim recurring Codex execution unless a durable Codex scheduler is actually configured and verified.
- Supply browser Cloud connection defines from build-time VITE settings with a publishable-only fallback in cloud-public-config.ts; deployments missing VITE settings must not break public reads or editorial sign-in.
