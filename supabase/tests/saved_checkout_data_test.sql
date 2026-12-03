begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(14);

insert into auth.users (id, aud, role, email, created_at, updated_at)
values
  ('11111111-1111-4111-8111-111111111111', 'authenticated', 'authenticated', 'saved-data-a@example.test', now(), now()),
  ('22222222-2222-4222-8222-222222222222', 'authenticated', 'authenticated', 'saved-data-b@example.test', now(), now());

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);

select lives_ok($$select public.change_saved_address('add', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '11111111-1111-4111-8111-111111111111', '{"name":"Home","first":"Alex","last":"Doe","street":"1 Main Street","line2":"","city":"New York","state":"NY","zip":"10001"}')$$, 'A can add an address');
select is((select count(*) from public.saved_shipping_addresses where is_default), 1::bigint, 'First address becomes default');
select lives_ok($$select public.change_saved_address('add', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '11111111-1111-4111-8111-111111111111', '{"name":"Work","first":"Alex","last":"Doe","street":"2 Main Street","line2":"","city":"New York","state":"NY","zip":"10001"}')$$, 'A can add another address');
select is((select name from public.saved_shipping_addresses where is_default), 'Home', 'Adding does not change the default');
select lives_ok($$select public.change_saved_address('default', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '11111111-1111-4111-8111-111111111111')$$, 'A can change the default');
select is((select name from public.saved_shipping_addresses where is_default), 'Work', 'The requested address is default');
select lives_ok($$select public.change_saved_address('delete', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '11111111-1111-4111-8111-111111111111')$$, 'A can delete the default address');
select is((select name from public.saved_shipping_addresses where is_default), 'Home', 'The remaining address becomes default');
select lives_ok($$select public.change_demo_card('add', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', '11111111-1111-4111-8111-111111111111', '{"brand":"Visa","type":"visa","last4":"4242","billingAddress":{"street":"1 Main Street","line2":"","city":"New York","state":"NY","zip":"10001"}}')$$, 'A can add a demo card');
select is((select count(*) from public.saved_demo_cards where is_default), 1::bigint, 'First demo card becomes default');

select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
select is((select count(*) from public.saved_shipping_addresses), 0::bigint, 'B cannot read A addresses');
select is((select count(*) from public.saved_demo_cards), 0::bigint, 'B cannot read A cards');
select throws_ok($$select public.change_saved_address('delete', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '22222222-2222-4222-8222-222222222222')$$, 'P0001', 'Address not found', 'B cannot delete A address');
select throws_ok($$select public.change_demo_card('delete', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', '11111111-1111-4111-8111-111111111111')$$, 'P0001', 'Authentication required', 'A stale request cannot mutate B data');

select * from finish();
rollback;
