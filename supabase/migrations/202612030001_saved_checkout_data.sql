-- Demo payment methods contain display metadata only. Never store card numbers or security codes.
create table public.saved_shipping_addresses (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  name text not null, first_name text not null, last_name text not null,
  street text not null, line2 text not null default '', city text not null,
  state text not null, zip text not null,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index saved_shipping_addresses_one_default on public.saved_shipping_addresses(user_id) where is_default;
alter table public.saved_shipping_addresses enable row level security;
create policy "Users manage their own shipping addresses" on public.saved_shipping_addresses for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create table public.saved_demo_cards (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  brand text not null check (brand in ('Card', 'Visa', 'Mastercard', 'American Express', 'Diners Club', 'Discover', 'Troy', 'JCB', 'UnionPay', 'Naranja', 'Verve', 'Maestro', 'Elo', 'Mir', 'Hiper', 'Hipercard')),
  card_type text check (card_type is null or card_type in ('visa', 'mastercard', 'american-express', 'diners-club', 'discover', 'troy', 'jcb', 'unionpay', 'naranja', 'verve', 'maestro', 'elo', 'mir', 'hiper', 'hipercard')),
  last4 text not null check (last4 ~ '^[0-9]{4}$'),
  billing_street text not null, billing_line2 text not null default '',
  billing_city text not null, billing_state text not null, billing_zip text not null,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index saved_demo_cards_one_default on public.saved_demo_cards(user_id) where is_default;
alter table public.saved_demo_cards enable row level security;
create policy "Users manage their own demo cards" on public.saved_demo_cards for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.saved_shipping_addresses, public.saved_demo_cards from public, anon;
revoke insert, update, delete on public.saved_shipping_addresses, public.saved_demo_cards from authenticated;
grant select on public.saved_shipping_addresses, public.saved_demo_cards to authenticated;

-- A per-user transaction lock serializes changes to either default and its replacement.
create function public.change_saved_address(p_action text, p_id uuid, p_expected_user uuid, p_data jsonb default '{}'::jsonb, p_make_default boolean default false, p_replacement_id uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); current_default uuid; remaining integer; next_default uuid;
begin
  if uid is null or uid is distinct from p_expected_user then raise exception 'Authentication required'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text, 0));
  select id into current_default from public.saved_shipping_addresses where user_id = uid and is_default;
  if p_action = 'add' then
    if p_make_default then update public.saved_shipping_addresses set is_default = false where user_id = uid and is_default; end if;
    insert into public.saved_shipping_addresses(id, user_id, name, first_name, last_name, street, line2, city, state, zip, is_default)
    values (p_id, uid, p_data->>'name', p_data->>'first', p_data->>'last', p_data->>'street', coalesce(p_data->>'line2', ''), p_data->>'city', p_data->>'state', p_data->>'zip', p_make_default or current_default is null);
  elsif p_action = 'update' then
    if not exists (select 1 from public.saved_shipping_addresses where user_id = uid and id = p_id) then raise exception 'Address not found'; end if;
    if p_make_default then update public.saved_shipping_addresses set is_default = false where user_id = uid and is_default; end if;
    update public.saved_shipping_addresses set name = p_data->>'name', first_name = p_data->>'first', last_name = p_data->>'last', street = p_data->>'street', line2 = coalesce(p_data->>'line2', ''), city = p_data->>'city', state = p_data->>'state', zip = p_data->>'zip', is_default = p_make_default or id = current_default where user_id = uid and id = p_id;
  elsif p_action = 'default' then
    if not exists (select 1 from public.saved_shipping_addresses where user_id = uid and id = p_id) then raise exception 'Address not found'; end if;
    update public.saved_shipping_addresses set is_default = false where user_id = uid and is_default;
    update public.saved_shipping_addresses set is_default = true where user_id = uid and id = p_id;
  elsif p_action = 'delete' then
    if not exists (select 1 from public.saved_shipping_addresses where user_id = uid and id = p_id) then raise exception 'Address not found'; end if;
    if p_id = current_default then
      select count(*) into remaining from public.saved_shipping_addresses where user_id = uid and id <> p_id;
      if remaining > 1 and not exists (select 1 from public.saved_shipping_addresses where user_id = uid and id = p_replacement_id and id <> p_id) then raise exception 'Choose a replacement'; end if;
      select id into next_default from public.saved_shipping_addresses where user_id = uid and id <> p_id order by (id = p_replacement_id) desc nulls last, created_at, id limit 1;
    end if;
    delete from public.saved_shipping_addresses where user_id = uid and id = p_id;
    if next_default is not null then update public.saved_shipping_addresses set is_default = true where user_id = uid and id = next_default; end if;
  else raise exception 'Unknown action'; end if;
  return (select jsonb_build_object('addresses', coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'first', first_name, 'last', last_name, 'street', street, 'line2', line2, 'city', city, 'state', state, 'zip', zip) order by created_at, id), '[]'::jsonb), 'defaultAddressId', (select id from public.saved_shipping_addresses where user_id = uid and is_default)) from public.saved_shipping_addresses where user_id = uid);
end $$;

create function public.change_demo_card(p_action text, p_id uuid, p_expected_user uuid, p_data jsonb default '{}'::jsonb, p_make_default boolean default false, p_replacement_id uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); current_default uuid; remaining integer; next_default uuid;
begin
  if uid is null or uid is distinct from p_expected_user then raise exception 'Authentication required'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text, 0));
  select id into current_default from public.saved_demo_cards where user_id = uid and is_default;
  if p_action = 'add' then
    if p_make_default then update public.saved_demo_cards set is_default = false where user_id = uid and is_default; end if;
    insert into public.saved_demo_cards(id, user_id, brand, card_type, last4, billing_street, billing_line2, billing_city, billing_state, billing_zip, is_default)
    values (p_id, uid, p_data->>'brand', p_data->>'type', p_data->>'last4', p_data->'billingAddress'->>'street', coalesce(p_data->'billingAddress'->>'line2', ''), p_data->'billingAddress'->>'city', p_data->'billingAddress'->>'state', p_data->'billingAddress'->>'zip', p_make_default or current_default is null);
  elsif p_action = 'billing' then
    update public.saved_demo_cards set billing_street = p_data->>'street', billing_line2 = coalesce(p_data->>'line2', ''), billing_city = p_data->>'city', billing_state = p_data->>'state', billing_zip = p_data->>'zip' where user_id = uid and id = p_id;
    if not found then raise exception 'Card not found'; end if;
  elsif p_action = 'default' then
    if not exists (select 1 from public.saved_demo_cards where user_id = uid and id = p_id) then raise exception 'Card not found'; end if;
    update public.saved_demo_cards set is_default = false where user_id = uid and is_default;
    update public.saved_demo_cards set is_default = true where user_id = uid and id = p_id;
  elsif p_action = 'delete' then
    if not exists (select 1 from public.saved_demo_cards where user_id = uid and id = p_id) then raise exception 'Card not found'; end if;
    if p_id = current_default then
      select count(*) into remaining from public.saved_demo_cards where user_id = uid and id <> p_id;
      if remaining > 1 and not exists (select 1 from public.saved_demo_cards where user_id = uid and id = p_replacement_id and id <> p_id) then raise exception 'Choose a replacement'; end if;
      select id into next_default from public.saved_demo_cards where user_id = uid and id <> p_id order by (id = p_replacement_id) desc nulls last, created_at, id limit 1;
    end if;
    delete from public.saved_demo_cards where user_id = uid and id = p_id;
    if next_default is not null then update public.saved_demo_cards set is_default = true where user_id = uid and id = next_default; end if;
  else raise exception 'Unknown action'; end if;
  return (select jsonb_build_object('cards', coalesce(jsonb_agg(jsonb_build_object('id', id, 'brand', brand, 'type', card_type, 'last4', last4, 'billingAddress', jsonb_build_object('street', billing_street, 'line2', billing_line2, 'city', billing_city, 'state', billing_state, 'zip', billing_zip)) order by created_at, id), '[]'::jsonb), 'defaultCardId', (select id from public.saved_demo_cards where user_id = uid and is_default)) from public.saved_demo_cards where user_id = uid);
end $$;
revoke all on function public.change_saved_address(text, uuid, uuid, jsonb, boolean, uuid) from public, anon;
revoke all on function public.change_demo_card(text, uuid, uuid, jsonb, boolean, uuid) from public, anon;
grant execute on function public.change_saved_address(text, uuid, uuid, jsonb, boolean, uuid) to authenticated;
grant execute on function public.change_demo_card(text, uuid, uuid, jsonb, boolean, uuid) to authenticated;
