-- Buscar, segunda parte: la ficha de cada negocio y «Pedir unirme» solo si el negocio tiene lugar en su equipo.
-- La ficha muestra lo que vería un cliente en el mostrador: sucursales con su dirección y horarios, el catálogo con
-- precio y las promociones vigentes. Nunca stock, ventas, caja, equipo, plan, cobros ni datos de facturación.

-- Lugar en el equipo ----------------------------------------------------------------------------------------------
-- Al aceptar un pedido la persona entra como empleada que maneja caja (answer_join): cuenta para employee_cap.
-- En Libreta el tope es 0, así que el negocio no recibe pedidos.
create function private.accepts_join(p_business uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.employee_cap(p_business) is null or private.team_size(p_business) < private.employee_cap(p_business)
$$;
revoke execute on function private.accepts_join(uuid) from public, anon;
grant execute on function private.accepts_join(uuid) to authenticated;

-- Buscar: + slug (enlace a la ficha) y accepts_requests. Cambia el tipo de retorno: drop y create.
drop function public.search_businesses(text, public.business_kind, integer);
drop function private.search_businesses(text, public.business_kind, integer);

create function private.search_businesses(p_query text, p_kind public.business_kind, p_page integer)
returns table (
  id uuid, slug text, name text, kind public.business_kind, description text, image_path text, branches jsonb, relation text,
  accepts_requests boolean, total bigint
)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_pattern text := '%' || replace(replace(replace(coalesce(btrim(p_query), ''), '\', '\\'), '%', '\%'), '_', '\_') || '%';
begin
  if v_me is null or not private.mfa_ok() then
    raise exception 'Escribe el código de tu app de autenticación para seguir.' using errcode = '42501';
  end if;
  return query
  with found as (
    select b.* from public.businesses b
    where b.listed and b.description is not null
      and (p_kind is null or b.kind = p_kind)
      and (
        b.name ilike v_pattern or b.description ilike v_pattern
        or exists (select 1 from public.branches br where br.business_id = b.id and (br.name ilike v_pattern or br.address ilike v_pattern))
      )
  )
  select f.id, f.slug, f.name, f.kind, f.description, f.image_path,
    (select coalesce(jsonb_agg(jsonb_build_object('id', br.id, 'name', br.name, 'address', br.address) order by br.created_at), '[]'::jsonb)
     from public.branches br where br.business_id = f.id),
    private.directory_relation(f.id, f.owner_id, v_me),
    private.accepts_join(f.id),
    count(*) over ()
  from found f
  order by f.name, f.id
  limit 12 offset (greatest(coalesce(p_page, 1), 1) - 1) * 12;
end;
$$;

-- Qué es la persona en el negocio: decide el botón de la tarjeta y de la ficha.
create function private.directory_relation(p_business uuid, p_owner uuid, p_me uuid) returns text
language sql stable security definer set search_path = ''
as $$
  select case
    when p_owner = p_me then 'dueño'
    when exists (select 1 from public.employees e where e.business_id = p_business and e.person_id = p_me and e.status = 'activo') then 'equipo'
    when exists (select 1 from public.employees e where e.business_id = p_business and e.person_id = p_me) then 'invitado'
    when exists (select 1 from public.join_requests r where r.business_id = p_business and r.person_id = p_me and r.status = 'pendiente') then 'pendiente'
  end
$$;
revoke execute on function private.directory_relation(uuid, uuid, uuid) from public, anon;
grant execute on function private.directory_relation(uuid, uuid, uuid) to authenticated;

create function public.search_businesses(p_query text default '', p_kind public.business_kind default null, p_page integer default 1)
returns table (
  id uuid, slug text, name text, kind public.business_kind, description text, image_path text, branches jsonb, relation text,
  accepts_requests boolean, total bigint
)
language sql stable security invoker set search_path = ''
as $$ select * from private.search_businesses(p_query, p_kind, p_page) $$;

revoke execute on function private.search_businesses(text, public.business_kind, integer) from public, anon;
grant execute on function private.search_businesses(text, public.business_kind, integer) to authenticated;
revoke execute on function public.search_businesses(text, public.business_kind, integer) from public, anon;
grant execute on function public.search_businesses(text, public.business_kind, integer) to authenticated;

-- Pedir unirse: además, el negocio tiene que tener lugar en su equipo.
create or replace function private.request_join(p_business uuid, p_branch uuid, p_message text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_business public.businesses;
  v_profile public.profiles;
  v_request uuid;
  v_message text := nullif(btrim(p_message), '');
begin
  if v_me is null or not private.mfa_ok() then
    raise exception 'Escribe el código de tu app de autenticación para seguir.' using errcode = '42501';
  end if;
  select * into v_business from public.businesses b where b.id = p_business;
  if v_business.id is null or not v_business.listed then
    raise exception 'Ese negocio ya no recibe pedidos.' using errcode = 'P0001';
  end if;
  if p_branch is not null and not exists (select 1 from public.branches br where br.id = p_branch and br.business_id = p_business) then
    raise exception 'Esa sucursal no es de este negocio.' using errcode = 'P0001';
  end if;
  if v_business.owner_id = v_me then
    raise exception 'Este negocio ya es tuyo.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.employees e where e.business_id = p_business and e.person_id = v_me and e.status = 'activo') then
    raise exception 'Ya trabajas en este negocio.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.employees e where e.business_id = p_business and e.person_id = v_me) then
    raise exception 'Ya te invitaron: acéptala en tus avisos.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.join_requests r where r.business_id = p_business and r.person_id = v_me and r.status = 'pendiente') then
    raise exception 'Ya pediste unirte. Espera la respuesta de quien administra el negocio.' using errcode = 'P0001';
  end if;
  if not private.accepts_join(p_business) then
    raise exception 'Este negocio no recibe pedidos por ahora.' using errcode = 'P0001';
  end if;

  select * into v_profile from public.profiles p where p.id = v_me;
  insert into public.join_requests (business_id, person_id, branch_id, message, person_name, person_email)
  values (p_business, v_me, p_branch, v_message, private.full_name(v_me), v_profile.email)
  returning id into v_request;

  insert into public.notifications (user_id, kind, business_id, join_request_id, data)
  values (v_business.owner_id, 'join_request', p_business, v_request, jsonb_build_object(
    'person', private.full_name(v_me),
    'business', v_business.name,
    'slug', v_business.slug,
    'branch', (select br.name from public.branches br where br.id = p_branch),
    'message', v_message
  ));
  return v_request;
end;
$$;

-- Ficha del negocio ------------------------------------------------------------------------------------------------
-- Solo negocios en Buscar (listed, con descripción). null si no existe o no está en la lista.
create function private.directory_business(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_business public.businesses;
  v_products integer;
begin
  if v_me is null or not private.mfa_ok() then
    raise exception 'Escribe el código de tu app de autenticación para seguir.' using errcode = '42501';
  end if;
  select * into v_business from public.businesses b where b.slug = p_slug and b.listed and b.description is not null;
  if v_business.id is null then
    return null;
  end if;
  select count(*) into v_products from public.products p
  where p.business_id = v_business.id and exists (select 1 from public.inventory i where i.product_id = p.id and i.price is not null);

  return jsonb_build_object(
    'business', jsonb_build_object(
      'id', v_business.id, 'slug', v_business.slug, 'name', v_business.name, 'kind', v_business.kind,
      'description', v_business.description, 'image_path', v_business.image_path,
      'relation', private.directory_relation(v_business.id, v_business.owner_id, v_me),
      'accepts_requests', private.accepts_join(v_business.id)
    ),
    'branches', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', br.id, 'name', br.name, 'address', br.address, 'image_path', br.image_path,
        'shifts', (
          select coalesce(jsonb_agg(jsonb_build_object('name', s.name, 'start', s.start_time, 'end', s.end_time, 'weekdays', s.weekdays)
            order by s.position, s.start_time), '[]'::jsonb)
          from public.shifts s where s.branch_id = br.id and s.archived_at is null
        )
      ) order by br.created_at), '[]'::jsonb)
      from public.branches br where br.business_id = v_business.id
    ),
    -- Con precio en alguna sucursal: los que no tienen (tipos de prenda sin precio) no se venden así.
    'products', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', x.id, 'name', x.name, 'category', x.category, 'image_path', x.image_path, 'min', x.min, 'max', x.max
      ) order by x.category nulls last, x.name), '[]'::jsonb)
      from (
        select p.id, p.name, c.name as category, p.image_path, min(i.price) as min, max(i.price) as max
        from public.products p
        join public.inventory i on i.product_id = p.id and i.price is not null
        left join public.categories c on c.id = p.category_id
        where p.business_id = v_business.id
        group by p.id, c.name
        order by c.name nulls last, p.name
        limit 500
      ) x
    ),
    'product_total', v_products,
    -- Las que valen hoy o más adelante, y solo si el plan del negocio tiene promociones (igual que promo_discount).
    'promotions', case when private.effective_plan(v_business.id) = 'Gratis' then '[]'::jsonb else (
      select coalesce(jsonb_agg(jsonb_build_object(
        'name', pr.name, 'kind', pr.kind, 'percent', pr.percent, 'price', pr.price, 'buy', pr.buy, 'pay', pr.pay,
        'weekdays', pr.weekdays, 'starts_on', pr.starts_on, 'ends_on', pr.ends_on,
        'branches', (select jsonb_agg(br.name order by br.created_at) from public.branches br where br.id = any (pr.branch_ids)),
        'products', (
          select coalesce(jsonb_agg(p.name order by p.name), '[]'::jsonb)
          from public.promotion_products pp join public.products p on p.id = pp.product_id where pp.promotion_id = pr.id
        )
      ) order by pr.created_at desc), '[]'::jsonb)
      from public.promotions pr
      where pr.business_id = v_business.id and pr.active and (pr.ends_on is null or pr.ends_on >= private.today())
    ) end
  );
end;
$$;

create function public.directory_business(p_slug text) returns jsonb
language sql stable security invoker set search_path = ''
as $$ select private.directory_business(p_slug) $$;

revoke execute on function private.directory_business(text) from public, anon;
grant execute on function private.directory_business(text) to authenticated;
revoke execute on function public.directory_business(text) from public, anon;
grant execute on function public.directory_business(text) to authenticated;

-- Fotos de la ficha -----------------------------------------------------------------------------------------------
-- El logo ya se veía; ahora también las fotos de sus sucursales.
create or replace function private.listed_image(p_name text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.businesses b where b.listed and b.image_path = p_name)
    or exists (select 1 from public.branches br join public.businesses b on b.id = br.business_id where b.listed and br.image_path = p_name)
$$;

-- Fotos de productos: la ruta empieza con el id del negocio.
create function private.listed_product_image(p_name text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.businesses b where b.id::text = split_part(p_name, '/', 1) and b.listed)
$$;
revoke execute on function private.listed_product_image(text) from public, anon;
grant execute on function private.listed_product_image(text) to authenticated;

create policy "Ver fotos de productos de negocios en Buscar" on storage.objects for select to authenticated
  using (bucket_id = 'product-images' and (select private.listed_product_image(name)));
