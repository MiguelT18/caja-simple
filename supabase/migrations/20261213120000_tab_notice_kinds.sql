-- Avisos del salón (docs/modelo-de-datos.md › Mesas y cocina). En su propia migración: un valor nuevo de un enum no se
-- puede usar en la misma transacción que lo crea.
alter type public.notification_kind add value if not exists 'dish_ready';
alter type public.notification_kind add value if not exists 'void_request';
alter type public.notification_kind add value if not exists 'table_call';
