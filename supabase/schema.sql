-- Run once in the Supabase SQL editor (Project -> SQL Editor -> New query).

create table if not exists lessons (
  id              text primary key,
  title           text        not null,
  image_url       text        not null,
  width           integer     not null check (width > 0),
  height          integer     not null check (height > 0),
  language        text        not null default 'en' check (language in ('en','hi')),
  published       boolean     not null default false,
  parts           jsonb       not null default '[]'::jsonb,
  edit_token_hash text        not null,
  checked_at      timestamptz,
  created_at      timestamptz not null default now()
);

-- Rate-limit bookkeeping (AI calls, lesson creation). Keys are hashed, never raw IPs.
create table if not exists usage (
  id         bigserial primary key,
  kind       text        not null,
  key        text        not null,
  created_at timestamptz not null default now()
);
create index if not exists usage_lookup on usage (kind, key, created_at desc);

-- Row Level Security ON with NO policies: the public anon key can read/write nothing.
-- Only our server, using the service-role key, touches these tables.
alter table lessons enable row level security;
alter table usage   enable row level security;

-- Public bucket for lesson pictures, with limits enforced by Supabase itself as a second fence.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('lesson-images', 'lesson-images', true, 2097152, array['image/png','image/jpeg'])
on conflict (id) do update
  set public = true, file_size_limit = 2097152, allowed_mime_types = array['image/png','image/jpeg'];
