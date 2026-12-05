-- Ideas con IA en vivo: mientras el agente trabaja, la Edge Function `ideas` avisa cada paso («Buscó qué se compra
-- junto los sábados») en el canal privado de quien pidió, «ideas:<uid>». Es otro canal que «negocio:<id>», porque
-- cada aviso de ese recarga las regiones de la página.

-- Escucha su propio canal, con la 2FA verificada. Sin insert: solo emite la base.
create policy "Avisos en vivo: tus ideas con IA" on realtime.messages
  for select to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and (select realtime.topic()) = 'ideas:' || (select auth.uid())::text
    and (select private.mfa_ok())
  );

-- Un paso del agente. Solo la Edge Function (service_role). Si el aviso falla, la generación sigue.
create function public.ai_ideas_step(p_user uuid, p_label text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform realtime.send(jsonb_build_object('label', left(p_label, 120)), 'step', 'ideas:' || p_user, true);
exception when others then
  raise warning 'ai_ideas_step: %', sqlerrm;
end;
$$;
revoke execute on function public.ai_ideas_step(uuid, text) from public, anon, authenticated;
grant execute on function public.ai_ideas_step(uuid, text) to service_role;
