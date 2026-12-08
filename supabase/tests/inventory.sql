\set ON_ERROR_STOP on
begin;
insert into inventory.books(id,title,stock_on_hand) values
('00000000-0000-0000-0000-000000000001','Test book',3),
('00000000-0000-0000-0000-000000000002','Unavailable book',0);
select public.reserve_inventory('10000000-0000-0000-0000-000000000001', '{"00000000-0000-0000-0000-000000000001":2}');
select public.reserve_inventory('10000000-0000-0000-0000-000000000001', '{"00000000-0000-0000-0000-000000000001":2}');
do $$ begin
  assert (select available_quantity = 1 from inventory.books where title='Test book'), 'Retry reserved twice';
  begin
    perform public.reserve_inventory('10000000-0000-0000-0000-000000000002', '{"00000000-0000-0000-0000-000000000001":1,"00000000-0000-0000-0000-000000000002":1}');
    raise exception 'Expected stock failure' using errcode='ZX001';
  exception when raise_exception then null;
  end;
  assert not exists(select from inventory.reservations where id='10000000-0000-0000-0000-000000000002');
  assert (select available_quantity = 1 from inventory.books where title='Test book'), 'Partial reservation leaked';
  begin
    perform public.reserve_inventory('10000000-0000-0000-0000-000000000001', '{"00000000-0000-0000-0000-000000000001":1}');
    raise exception 'Expected retry mismatch' using errcode='ZX001';
  exception when raise_exception then null;
  end;
end $$;
select public.resolve_inventory('10000000-0000-0000-0000-000000000001','paid');
select public.resolve_inventory('10000000-0000-0000-0000-000000000001','paid');
do $$ begin
  assert (select stock_on_hand=1 and stock_reserved=0 from inventory.books where title='Test book'), 'Payment deducted twice';
  begin
    perform public.resolve_inventory('10000000-0000-0000-0000-000000000001','released');
    raise exception 'Expected terminal-state conflict' using errcode='ZX001';
  exception when raise_exception then null;
  end;
end $$;
select public.reserve_inventory('10000000-0000-0000-0000-000000000003', '{"00000000-0000-0000-0000-000000000001":1}');
select public.resolve_inventory('10000000-0000-0000-0000-000000000003','released');
select public.resolve_inventory('10000000-0000-0000-0000-000000000003','released');
select public.adjust_inventory('00000000-0000-0000-0000-000000000001',5,'Print run received');
do $$ begin
  assert (select available_quantity=6 from inventory.books where title='Test book');
  assert not has_function_privilege('anon','public.reserve_inventory(uuid,jsonb)','EXECUTE');
  assert not has_function_privilege('authenticated','public.resolve_inventory(uuid,text)','EXECUTE');
  assert has_function_privilege('service_role','public.reserve_inventory(uuid,jsonb)','EXECUTE');
  begin
    perform public.adjust_inventory('00000000-0000-0000-0000-000000000001',-7,'Invalid adjustment');
    raise exception 'Expected nonnegative constraint' using errcode='ZX001';
  exception when check_violation then null;
  end;
end $$;
rollback;
