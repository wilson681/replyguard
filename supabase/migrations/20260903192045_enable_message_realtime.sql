grant select on public.messages to anon;

create policy "Demo dashboard can receive message changes"
on public.messages
for select
to anon
using (
  exists (
    select 1
    from public.conversations
    where conversations.id = messages.conversation_id
      and conversations.business_id = '00000000-0000-4000-8000-000000000001'::uuid
  )
);

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;
end
$$;
