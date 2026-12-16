-- El rubro se elige al crear el negocio y no cambia: de él dependen secciones y datos (en un restaurante, el menú,
-- las mesas, la cocina y las cuentas por mesa). Nadie lo cambia desde la app; solo un cambio hecho a mano en la base
-- (rol postgres, sin sesión) puede, y con cuidado de migrar esos datos.
create function private.keep_business_kind() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.kind is distinct from old.kind and auth.uid() is not null then
    raise exception 'El rubro del negocio se elige al crearlo y no se puede cambiar.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke execute on function private.keep_business_kind() from public, anon, authenticated;
create trigger businesses_keep_kind before update of kind on public.businesses
  for each row execute function private.keep_business_kind();
