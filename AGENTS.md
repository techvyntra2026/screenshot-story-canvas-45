<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Checkout architecture
- Public checkout uses loader-backed Query reads and integer minor-unit pricing; authoritative checkout validation remains server-side to prevent price tampering.
- Administrative content lives under the authenticated layout and every administrative operation checks server-side roles; no client-side role assignment is allowed.
- Gateway adapters must implement official tokenized checkout and authenticated webhooks before payments activate; never create fake payment approvals or card inputs. Credentials are write-only in the admin UI and AES-256-GCM encrypted at rest; reads expose only configured field names.
- Store banner object paths in private media storage and issue expiring signed display URLs; never persist an expiring URL as configuration.
- Legacy cart query parameters contain only product IDs and quantities. External stores create HMAC-signed, expiring checkout sessions through their backend; browsers receive only an opaque session UUID, and authoritative prices remain server-side. Session storage preserves only an unfinished contact form.
