# ReplyGuard

ReplyGuard is a deterministic WhatsApp follow-up reminder system for busy businesses. Incoming WhatsApp Cloud API events create or reopen one conversation per contact, the dashboard surfaces unanswered conversations in real time, and a Cloudflare scheduled Worker sends one deduplicated WhatsApp digest when conversations become overdue.

No AI, generated replies, or customer-side app is involved.

## Architecture

```text
Customer WhatsApp
  -> Meta WhatsApp Cloud API webhook
  -> Next.js route on Cloudflare Workers
  -> Supabase Postgres + Realtime
  -> ReplyGuard dashboard

Cloudflare scheduled Worker (every minute)
  -> protected reminder scan route
  -> eligibility + digest + deduplication
  -> Meta WhatsApp Cloud API
  -> configured business-owner recipient
```

The frontend and API run as a Next.js 16 application deployed through Vinext on Cloudflare Workers. A separate small Worker owns the one-minute cron trigger and invokes the app through a zero-cost Cloudflare service binding. Notification frequency is controlled by persisted reminder settings, independently of the cron frequency.

## Local setup

Requirements: Node.js 22+, npm, and optionally the Supabase CLI, Wrangler, and `cloudflared`. Project CLIs are available through `npx`.

1. Copy `.env.example` to `.env.local` and fill the existing Supabase and Meta WhatsApp values. Never commit `.env.local`.
2. Install dependencies with `npm install`.
3. Link and migrate the existing Supabase project:

   ```bash
   npx supabase login
   npx supabase link --project-ref <project-ref>
   npx supabase db push --linked
   ```

4. Run `npm run dev` and open `http://localhost:3000`.

The local-only `/dev/demo` screen drives the same conversation and reminder services as production. It can create inbound, outbound, and overdue events, preview a digest, trigger a scan, and reset demo conversation data.

For local Meta webhook testing, run `npm run tunnel:dev` in another terminal and use the generated HTTPS URL plus `/api/webhooks/whatsapp` as the temporary callback.

## Environment

All supported keys are documented in `.env.example`:

- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and `SUPABASE_SECRET_KEY`
- `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_BUSINESS_ACCOUNT_ID`, `WHATSAPP_VERIFY_TOKEN`, and `META_APP_SECRET`
- `WHATSAPP_REMINDER_RECIPIENT`, or the recipient saved from Settings
- Optional template fields: `WHATSAPP_REMINDER_TEMPLATE_NAME` and `WHATSAPP_REMINDER_TEMPLATE_LANGUAGE`
- `META_GRAPH_API_VERSION`, `APP_URL`, `DEMO_MODE`, and `CRON_SECRET`

Free-form reminder text is used when no template is configured and the Meta conversation window permits it. Set an approved template name for messages outside that window.

## Commands

```bash
npm run dev                 # Next.js local development
npm run tunnel:dev          # Cloudflare Tunnel to local Next.js
npm test                    # Vitest suite
npm run lint                # ESLint
npm run typecheck           # TypeScript
npm run build               # Next.js production build
npm run cf:check            # Vinext compatibility report
npm run cf:build            # Cloudflare application build
npm run cf:deploy           # Build and deploy the application Worker
npm run scheduler:dev       # Local scheduled-event test
npm run scheduler:deploy    # Deploy the minute scheduler Worker
```

## Production deployment

1. Deploy the app with `npm run cf:deploy`.
2. Upload `.env.local` to the application Worker with `npx wrangler secret bulk .env.local --name replyguard` and add a strong `CRON_SECRET`.
3. Put the production `APP_URL` and the same `CRON_SECRET` on `replyguard-reminder-scheduler`, then run `npm run scheduler:deploy`.
4. Configure the existing Meta app callback as `<APP_URL>/api/webhooks/whatsapp`, use `WHATSAPP_VERIFY_TOKEN` for verification, and subscribe the app to the WhatsApp `messages` field.

The webhook validates Meta's `X-Hub-Signature-256`, separates message and delivery-status events, stores raw event audit records, and is idempotent across webhook retries. The reminder path records its batch, Meta message ID, timestamp, status, and delivery result.

## Conversation rules

- A new customer message makes the contact's conversation `PENDING`, including after a reply, no-reply decision, or snooze.
- A business reply later than the newest customer message makes it `REPLIED`.
- “No reply needed” makes it `NO_REPLY_NEEDED` until that customer messages again.
- A snooze temporarily removes it from Pending; a new inbound message cancels the snooze immediately.
- Reminder eligibility requires a pending overdue conversation, allowed working hours, and no successful reminder inside the repeat interval.

## Security and current scope

Secrets are server-only and `.env.local` is ignored by Git. Database tables use RLS; the anonymous browser role can only select the seeded demo business's conversation rows for Realtime notifications. Full data access and all writes use server routes with the Supabase secret key.

This MVP is intentionally a single seeded demo business without end-user authentication. Before multi-tenant production use, add authentication and tenant authorization to the dashboard and route handlers. The Meta test business number is API-only and is not a WhatsApp Business mobile inbox.
