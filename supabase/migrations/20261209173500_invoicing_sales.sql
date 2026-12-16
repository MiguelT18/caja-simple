-- Facturación, paso 3: a nombre de quién va la factura de una venta y si ya se facturó. Caja Simple no emite: la
-- factura se hace en el Portal Web del SIN con «Datos para facturar» (Ventas) y aquí queda su número. Más adelante,
-- el proveedor autorizado guardará aquí lo suyo (CUF, etc.). Ver docs/modelo-de-datos.md › Facturación.

create table public.sale_invoices (
  sale_id uuid primary key references public.sales (id) on delete cascade,
  -- NIT o CI del cliente y su nombre o razón social, como los pide el Portal.
  customer_tax_id text not null check (customer_tax_id ~ '^[0-9A-Za-z-]{1,20}$'),
  customer_name text not null check (char_length(customer_name) between 1 and 120),
  status text not null default 'por_facturar' check (status in ('por_facturar', 'facturada')),
  -- El número de la factura que dio el Portal.
  invoice_number text check (char_length(invoice_number) between 1 and 30),
  marked_by uuid references public.profiles (id) on delete set null,
  marked_at timestamptz,
  created_at timestamptz not null default now(),
  constraint sale_invoices_number_when_done check ((status = 'facturada') = (invoice_number is not null))
);
create index sale_invoices_pending_idx on public.sale_invoices (created_at) where status = 'por_facturar';
create index sale_invoices_marked_by_idx on public.sale_invoices (marked_by);
alter table public.sale_invoices enable row level security;
-- La ves si ves la venta (la política de sales decide).
create policy "Ver la factura de ventas que ves" on public.sale_invoices for select to authenticated
  using (exists (select 1 from public.sales s where s.id = sale_id));
create policy "Exige la verificación en dos pasos" on public.sale_invoices as restrictive for all to authenticated
  using ((select private.mfa_ok())) with check ((select private.mfa_ok()));
-- Se escribe solo con register_sale y mark_invoiced.
revoke all on public.sale_invoices from anon, authenticated;
grant select on public.sale_invoices to authenticated;

-- register_sale: igual que en 20261108190100_promotions_fixes.sql, con `p_invoice` ({ taxId, name }) opcional al final.
-- charge_order la llama con 5 argumentos y sigue igual.
drop function public.register_sale(uuid, uuid, uuid, public.payment_method, jsonb, timestamptz);
drop function private.register_sale(uuid, uuid, uuid, public.payment_method, jsonb, timestamptz);

create function private.register_sale(p_sale uuid, p_branch uuid, p_shift uuid, p_payment public.payment_method, p_items jsonb,
  p_sold_at timestamptz default null, p_invoice jsonb default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_opened timestamptz;
begin
  -- Security definer salta RLS, y con ella la política de la verificación en dos pasos: se exige aquí.
  if not private.mfa_ok() then
    raise exception 'Escribe el código de tu app de autenticación para seguir.' using errcode = '42501';
  end if;
  if not private.can_use_branch(p_branch) then
    raise exception 'No tienes acceso a esa sucursal.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'La venta no tiene productos' using errcode = 'P0001';
  end if;
  if jsonb_array_length(p_items) > 200 then
    raise exception 'La venta tiene demasiadas líneas (máximo 200)' using errcode = 'P0001';
  end if;

  -- La hora que manda el dispositivo, dentro del turno abierto: ni antes de abrirlo ni en el futuro.
  select c.opened_at into v_opened from public.shift_closes c
  where c.shift_id = p_shift and c.branch_id = p_branch and c.status = 'en-curso';

  -- El trigger sales_require_open_shift exige el turno abierto y pone la fecha de caja.
  insert into public.sales (id, branch_id, shift_id, payment_method, occurred_at)
  values (p_sale, p_branch, p_shift, coalesce(p_payment, 'efectivo'),
          least(now(), greatest(coalesce(p_sold_at, now()), coalesce(v_opened, now()))))
  on conflict (id) do nothing;
  if not found then
    if exists (select 1 from public.sales s where s.id = p_sale and s.branch_id = p_branch and s.recorded_by = (select auth.uid())) then
      return p_sale;
    end if;
    raise exception 'No se pudo registrar la venta. Vuelve a intentarlo.' using errcode = 'P0001';
  end if;

  insert into public.sale_items (sale_id, product_id, qty, unit_price)
  select p_sale, (x ->> 'productId')::uuid, (x ->> 'qty')::integer, coalesce((x ->> 'price')::numeric(12, 2), 0)
  from jsonb_array_elements(p_items) x
  order by (x ->> 'productId')::uuid;

  if p_invoice is not null then
    insert into public.sale_invoices (sale_id, customer_tax_id, customer_name)
    values (p_sale, btrim(p_invoice ->> 'taxId'), btrim(p_invoice ->> 'name'));
  end if;
  return p_sale;
end;
$$;

create function public.register_sale(p_sale uuid, p_branch uuid, p_shift uuid, p_payment public.payment_method, p_items jsonb,
  p_sold_at timestamptz default null, p_invoice jsonb default null)
returns uuid
language sql security invoker set search_path = ''
as $$ select private.register_sale(p_sale, p_branch, p_shift, p_payment, p_items, p_sold_at, p_invoice) $$;

revoke execute on function private.register_sale(uuid, uuid, uuid, public.payment_method, jsonb, timestamptz, jsonb),
  public.register_sale(uuid, uuid, uuid, public.payment_method, jsonb, timestamptz, jsonb) from public, anon;
grant execute on function private.register_sale(uuid, uuid, uuid, public.payment_method, jsonb, timestamptz, jsonb),
  public.register_sale(uuid, uuid, uuid, public.payment_method, jsonb, timestamptz, jsonb) to authenticated;

-- Marcar como facturada con el número del Portal (o corregirlo): la dueña, o quien registró la venta. Volver a «por
-- facturar» (p_number null), solo la dueña.
create function private.mark_invoiced(p_sale uuid, p_number text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_sale public.sales;
  v_owner boolean;
begin
  if not private.mfa_ok() then
    raise exception 'Escribe el código de tu app de autenticación para seguir.' using errcode = '42501';
  end if;
  select * into v_sale from public.sales s where s.id = p_sale;
  v_owner := v_sale.id is not null and private.owns_branch(v_sale.branch_id);
  if v_sale.id is null or not (v_owner or v_sale.recorded_by = (select auth.uid())) then
    raise exception 'Solo quien registró la venta o quien administra el negocio la marca como facturada.' using errcode = '42501';
  end if;
  if nullif(btrim(p_number), '') is null and not v_owner then
    raise exception 'Solo quien administra el negocio la vuelve a «Por facturar».' using errcode = '42501';
  end if;
  update public.sale_invoices
  set status = case when nullif(btrim(p_number), '') is null then 'por_facturar' else 'facturada' end,
      invoice_number = nullif(btrim(p_number), ''),
      marked_by = (select auth.uid()), marked_at = now()
  where sale_id = p_sale;
  if not found then
    raise exception 'Esa venta no tiene datos de factura.' using errcode = 'P0001';
  end if;
end;
$$;

create function public.mark_invoiced(p_sale uuid, p_number text) returns void
language sql security invoker set search_path = ''
as $$ select private.mark_invoiced(p_sale, p_number) $$;

revoke execute on function private.mark_invoiced(uuid, text), public.mark_invoiced(uuid, text) from public, anon;
grant execute on function private.mark_invoiced(uuid, text), public.mark_invoiced(uuid, text) to authenticated;
