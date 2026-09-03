create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  timezone text not null default 'Asia/Kuala_Lumpur',
  whatsapp_phone_number_id text,
  whatsapp_business_account_id text,
  last_webhook_at timestamptz,
  webhook_status text not null default 'WAITING'
    check (webhook_status in ('WAITING', 'HEALTHY', 'ERROR')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  wa_id text not null,
  phone text not null,
  name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, wa_id)
);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  contact_id uuid not null references public.contacts(id) on delete cascade,
  status text not null default 'PENDING'
    check (status in ('PENDING', 'REPLIED', 'NO_REPLY_NEEDED', 'SNOOZED')),
  last_customer_message_at timestamptz,
  last_business_message_at timestamptz,
  last_message_at timestamptz,
  last_message_preview text,
  snoozed_until timestamptz,
  handled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, contact_id)
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  whatsapp_message_id text,
  direction text not null check (direction in ('INBOUND', 'OUTBOUND')),
  message_type text not null default 'text',
  text text,
  sent_at timestamptz not null,
  created_at timestamptz not null default now()
);

create unique index messages_whatsapp_message_id_key
  on public.messages (whatsapp_message_id)
  where whatsapp_message_id is not null;

create table public.reminder_settings (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null unique references public.businesses(id) on delete cascade,
  first_reminder_minutes integer not null default 60 check (first_reminder_minutes > 0),
  repeat_reminder_minutes integer not null default 180 check (repeat_reminder_minutes > 0),
  work_start time not null default '09:00',
  work_end time not null default '19:00',
  timezone text not null default 'Asia/Kuala_Lumpur',
  weekend_enabled boolean not null default false,
  reminder_recipient text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.reminder_logs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  reminder_batch_id uuid not null,
  dedupe_key text not null unique,
  meta_message_id text,
  sent_at timestamptz,
  type text not null default 'DIGEST',
  delivery_status text not null default 'PROCESSING'
    check (delivery_status in ('PROCESSING', 'SENT', 'DELIVERED', 'READ', 'FAILED')),
  delivery_result jsonb,
  created_at timestamptz not null default now()
);

create table public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null default 'META_WHATSAPP',
  external_event_id text not null,
  payload jsonb not null,
  status text not null default 'RECEIVED'
    check (status in ('RECEIVED', 'PROCESSED', 'IGNORED', 'FAILED')),
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  error_message text,
  unique (provider, external_event_id)
);

create index conversations_pending_order_idx
  on public.conversations (business_id, last_customer_message_at)
  where status = 'PENDING';
create index conversations_history_idx
  on public.conversations (business_id, handled_at desc)
  where status in ('REPLIED', 'NO_REPLY_NEEDED');
create index messages_conversation_sent_idx
  on public.messages (conversation_id, sent_at desc);
create index reminder_logs_latest_idx
  on public.reminder_logs (conversation_id, sent_at desc);
create index webhook_events_received_idx
  on public.webhook_events (received_at desc);

create trigger businesses_set_updated_at
before update on public.businesses
for each row execute function public.set_updated_at();
create trigger contacts_set_updated_at
before update on public.contacts
for each row execute function public.set_updated_at();
create trigger conversations_set_updated_at
before update on public.conversations
for each row execute function public.set_updated_at();
create trigger reminder_settings_set_updated_at
before update on public.reminder_settings
for each row execute function public.set_updated_at();

alter table public.businesses enable row level security;
alter table public.contacts enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.reminder_settings enable row level security;
alter table public.reminder_logs enable row level security;
alter table public.webhook_events enable row level security;

-- The browser only receives conversation change notifications. All joined contact,
-- message, settings, and mutation data goes through server-only route handlers.
grant select on public.conversations to anon;
create policy "Demo dashboard can receive conversation changes"
on public.conversations
for select
to anon
using (business_id = '00000000-0000-4000-8000-000000000001'::uuid);

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'conversations'
  ) then
    alter publication supabase_realtime add table public.conversations;
  end if;
end
$$;

insert into public.businesses (
  id,
  name,
  timezone,
  whatsapp_phone_number_id,
  whatsapp_business_account_id
)
values (
  '00000000-0000-4000-8000-000000000001',
  'ReplyGuard Demo',
  'Asia/Kuala_Lumpur',
  null,
  null
)
on conflict (id) do update
set name = excluded.name,
    timezone = excluded.timezone;

insert into public.reminder_settings (
  business_id,
  first_reminder_minutes,
  repeat_reminder_minutes,
  work_start,
  work_end,
  timezone,
  weekend_enabled
)
values (
  '00000000-0000-4000-8000-000000000001',
  60,
  180,
  '09:00',
  '19:00',
  'Asia/Kuala_Lumpur',
  false
)
on conflict (business_id) do nothing;
