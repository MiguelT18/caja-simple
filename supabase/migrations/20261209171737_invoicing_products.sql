-- Facturación, paso 2: los datos fiscales de cada producto del catálogo (una vez por negocio, valen en todas las
-- sucursales). Con ellos se arman las líneas de la factura. Ver docs/modelo-de-datos.md › Facturación.

alter table public.products
  add column sin_activity_code text check (sin_activity_code ~ '^[0-9]{1,10}$'),
  add column sin_product_code text check (sin_product_code ~ '^[0-9]{1,10}$'),
  add column sin_unit_code smallint check (sin_unit_code > 0);
comment on column public.products.sin_activity_code is 'Actividad económica del SIN con la que se factura.';
comment on column public.products.sin_product_code is 'Código de producto o servicio del SIN (catálogo de productos).';
comment on column public.products.sin_unit_code is 'Código de unidad de medida del SIN.';
