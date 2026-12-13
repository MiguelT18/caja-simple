-- Cobrar un encargo y sus adelantos son solo de los encargos: una cuenta de mesa se cobra con charge_tab.
do $$
declare
  v_fn regprocedure;
  v_def text;
  v_old text;
begin
  foreach v_fn in array array[
    'private.charge_order(uuid, uuid, uuid, public.payment_method, jsonb)'::regprocedure,
    'private.add_order_deposit(uuid, uuid, uuid, numeric, public.payment_method, boolean)'::regprocedure
  ] loop
    v_def := pg_get_functiondef(v_fn);
    v_old := 'if not found or not private.can_use_branch(v_order.branch_id) then';
    if position(v_old in v_def) = 0 then
      raise exception '% cambió: revisa el filtro de encargos', v_fn;
    end if;
    execute replace(v_def, v_old, 'if not found or v_order.kind <> ''encargo'' or not private.can_use_branch(v_order.branch_id) then');
  end loop;
end;
$$;
