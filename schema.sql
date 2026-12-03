-- Gym Log: run this once in Supabase (SQL Editor > New query > paste > Run).

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  invite_code text unique not null,
  created_at timestamptz not null default now()
);

create table public.friendships (
  user_a uuid not null references auth.users(id) on delete cascade,
  user_b uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_a, user_b)
);

create table public.workouts (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  ts bigint not null,
  exercise text not null,
  sets jsonb not null,
  notes text not null default '',
  created_at timestamptz not null default now()
);
create index workouts_user_ts on public.workouts (user_id, ts desc);

alter table public.profiles    enable row level security;
alter table public.friendships enable row level security;
alter table public.workouts    enable row level security;

-- Is `other` one of my friends? (security definer so it can read friendships)
create function public.is_friend(other uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.friendships where user_a = auth.uid() and user_b = other)
$$;

-- profiles: see your own and your friends'; edit only your own username
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_friend(id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
revoke update on public.profiles from authenticated;
grant update (username) on public.profiles to authenticated;

-- friendships: you can only read your own rows; changes go through the functions below
create policy friendships_select on public.friendships for select to authenticated
  using (user_a = auth.uid());

-- workouts: read your own and your friends'; write only your own
create policy workouts_select on public.workouts for select to authenticated
  using (user_id = auth.uid() or public.is_friend(user_id));
create policy workouts_insert on public.workouts for insert to authenticated
  with check (user_id = auth.uid());
create policy workouts_update on public.workouts for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy workouts_delete on public.workouts for delete to authenticated
  using (user_id = auth.uid());

-- New account -> profile with a random name and an 8-character invite code
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  loop
    begin
      insert into public.profiles (id, username, invite_code)
      values (new.id,
              'lifter' || floor(random() * 9000 + 1000)::int::text,
              upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8)));
      exit;
    exception when unique_violation then
      null; -- name or code collided, try again
    end;
  end loop;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Add a friend by invite code (mutual)
create function public.add_friend_by_code(code text) returns text
language plpgsql security definer set search_path = public as $$
declare f public.profiles;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select * into f from public.profiles where invite_code = upper(trim(code));
  if not found then raise exception 'No one has that code'; end if;
  if f.id = auth.uid() then raise exception 'That is your own code'; end if;
  insert into public.friendships (user_a, user_b)
    values (auth.uid(), f.id), (f.id, auth.uid())
    on conflict do nothing;
  return f.username;
end $$;

create function public.remove_friend(friend uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.friendships
   where (user_a = auth.uid() and user_b = friend) or (user_a = friend and user_b = auth.uid());
end $$;

create function public.regenerate_invite_code() returns text
language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  loop
    c := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8));
    begin
      update public.profiles set invite_code = c where id = auth.uid();
      return c;
    exception when unique_violation then
      null;
    end;
  end loop;
end $$;

-- Only signed-in users may call these
revoke all on function public.add_friend_by_code(text)  from public, anon;
revoke all on function public.remove_friend(uuid)       from public, anon;
revoke all on function public.regenerate_invite_code()  from public, anon;
revoke all on function public.is_friend(uuid)           from public, anon;
grant execute on function public.add_friend_by_code(text)  to authenticated;
grant execute on function public.remove_friend(uuid)       to authenticated;
grant execute on function public.regenerate_invite_code()  to authenticated;
grant execute on function public.is_friend(uuid)           to authenticated;
-- The signup trigger function must not be callable through the API
revoke all on function public.handle_new_user() from public, anon, authenticated;

-- ---- Weekly training plan (added later; safe to run on its own on an existing project) ----
create table if not exists public.plans (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.plans enable row level security;
create policy plans_select on public.plans for select to authenticated using (user_id = auth.uid());
create policy plans_insert on public.plans for insert to authenticated with check (user_id = auth.uid());
create policy plans_update on public.plans for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy plans_delete on public.plans for delete to authenticated using (user_id = auth.uid());
