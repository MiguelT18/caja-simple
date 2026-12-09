-- Facturación, paso 1: los datos fiscales del negocio y de cada sucursal. Caja Simple no emite facturas: con estos
-- datos ayuda a llenarlas en el Portal Web del SIN, y más adelante se los pasará a un proveedor autorizado.
-- Ver docs/modelo-de-datos.md › Facturación.

alter table public.businesses
  add column tax_id text check (tax_id ~ '^[0-9]{5,15}$'),
  add column legal_name text check (char_length(legal_name) between 1 and 120),
  -- Las modalidades en línea del SIN (RND 102000000017).
  add column invoicing_mode text check (invoicing_mode in ('portal_web', 'computarizada_en_linea', 'electronica_en_linea'));
comment on column public.businesses.tax_id is 'NIT del negocio, solo dígitos.';
comment on column public.businesses.legal_name is 'Razón social, como figura en el padrón del SIN.';
comment on column public.businesses.invoicing_mode is 'Modalidad de facturación que le asignó el SIN.';
grant update (tax_id, legal_name, invoicing_mode) on public.businesses to authenticated;

-- Códigos que da el SIN al registrar la sucursal (0 = casa matriz) y el punto de venta.
alter table public.branches
  add column sin_branch_code smallint check (sin_branch_code >= 0),
  add column sin_pos_code smallint check (sin_pos_code >= 0);
comment on column public.branches.sin_branch_code is 'Código de sucursal en el SIN (0 = casa matriz).';
comment on column public.branches.sin_pos_code is 'Código del punto de venta en el SIN.';
