-- El afiliado carga desde /app/cuenta/afiliado el QR con el que quiere cobrar. Va en un bucket privado, en su carpeta;
-- la ficha solo la puede cambiar por esta función (nadie tiene UPDATE sobre affiliates).
alter table public.affiliates
  add column payout_qr_path text,
  add column payout_qr_updated_at timestamptz;
comment on column public.affiliates.payout_qr_path is 'QR de cobro del afiliado, en el bucket payout-qr. Revisa el nombre del titular antes de pagar.';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payout-qr', 'payout-qr', false, 2097152, array['image/jpeg', 'image/png', 'image/webp']);

-- La verificación en dos pasos ya la exige la política restrictiva de storage.objects.
create policy "Subir tu QR de cobro" on storage.objects for insert to authenticated
  with check (bucket_id = 'payout-qr' and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (select 1 from public.affiliates a where a.id = (select auth.uid()) and a.active));
create policy "Ver tu QR de cobro" on storage.objects for select to authenticated
  using (bucket_id = 'payout-qr' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Borrar tu QR de cobro" on storage.objects for delete to authenticated
  using (bucket_id = 'payout-qr' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- null quita el QR.
create function public.set_payout_qr(p_path text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.mfa_ok() then
    raise exception 'Escribe el código de tu app de autenticación para seguir.' using errcode = '42501';
  end if;
  if p_path is not null and p_path not like (select auth.uid())::text || '/%' then
    raise exception 'Ese archivo no es tuyo.' using errcode = '42501';
  end if;
  update public.affiliates set payout_qr_path = p_path, payout_qr_updated_at = now()
  where id = (select auth.uid()) and active;
  if not found then
    raise exception 'Solo un afiliado activo puede cargar su QR.' using errcode = '42501';
  end if;
end;
$$;
revoke execute on function public.set_payout_qr(text) from public, anon;
grant execute on function public.set_payout_qr(text) to authenticated;
