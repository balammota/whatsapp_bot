-- Cumpleaños WhatsApp — esquema inicial
-- Ejecutar en el SQL Editor de Supabase

create extension if not exists "pgcrypto";

create table if not exists public.config (
  id int primary key default 1 check (id = 1),
  mensaje_template text not null default '¡Feliz cumpleaños, {nombre}! Que tengas un día increíble.',
  telefono_dueno text not null default '',
  hora_envio text not null default '09:00',
  timezone text not null default 'America/Mexico_City',
  updated_at timestamptz not null default now()
);

insert into public.config (id) values (1)
on conflict (id) do nothing;

create table if not exists public.personas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  telefono text not null,
  fecha_cumple date not null,
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists personas_fecha_cumple_idx
  on public.personas (extract(month from fecha_cumple), extract(day from fecha_cumple));

create table if not exists public.message_logs (
  id uuid primary key default gen_random_uuid(),
  persona_id uuid references public.personas (id) on delete set null,
  nombre text not null,
  telefono text not null,
  mensaje text not null,
  status text not null check (status in ('sent', 'error', 'skipped')),
  error text,
  enviado_at timestamptz not null default now()
);

create index if not exists message_logs_enviado_at_idx
  on public.message_logs (enviado_at desc);

-- Credenciales Baileys (multi-device auth) guardadas como filas clave/valor
create table if not exists public.baileys_auth (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.baileys_meta (
  id int primary key default 1 check (id = 1),
  linked boolean not null default false,
  last_connected_at timestamptz,
  last_run_at timestamptz,
  last_run_summary text,
  updated_at timestamptz not null default now()
);

insert into public.baileys_meta (id) values (1)
on conflict (id) do nothing;

-- RLS: la app usa service role en servidor; para el cliente de Vercel
-- conviene políticas abiertas solo si usas anon key con cuidado,
-- o mejor API routes con service role. Aquí habilitamos RLS y
-- permitimos acceso con anon para MVP local (ajusta en producción).

alter table public.config enable row level security;
alter table public.personas enable row level security;
alter table public.message_logs enable row level security;
alter table public.baileys_auth enable row level security;
alter table public.baileys_meta enable row level security;

create policy "config_all" on public.config for all using (true) with check (true);
create policy "personas_all" on public.personas for all using (true) with check (true);
create policy "message_logs_all" on public.message_logs for all using (true) with check (true);
create policy "baileys_auth_all" on public.baileys_auth for all using (true) with check (true);
create policy "baileys_meta_all" on public.baileys_meta for all using (true) with check (true);
