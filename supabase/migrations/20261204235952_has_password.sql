-- ¿Tu cuenta tiene contraseña? (Tu cuenta › Contraseña y Borrar la cuenta). Quien entró con Google y creó una
-- con auth.updateUser no gana una identidad «email»: solo se nota en auth.users.encrypted_password.
-- Devuelve solo un sí/no sobre tu propia cuenta, nunca el hash.
create function private.has_password() returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(u.encrypted_password, '') <> '' from auth.users u where u.id = (select auth.uid())
$$;

revoke execute on function private.has_password() from public, anon, authenticated;
grant execute on function private.has_password() to authenticated;

create function public.has_password() returns boolean
language sql stable security invoker set search_path = ''
as $$ select coalesce(private.has_password(), false) $$;

revoke execute on function public.has_password() from public, anon;
grant execute on function public.has_password() to authenticated;
