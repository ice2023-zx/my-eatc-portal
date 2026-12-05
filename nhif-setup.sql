-- Run ONCE in Supabase: SQL Editor > New query > paste > Run

create table if not exists public.nhif_batches (
    id          uuid primary key default gen_random_uuid(),
    title       text not null,
    description text,
    file_name   text not null,
    file_path   text not null unique,
    uploaded_by uuid default auth.uid() references auth.users(id) on delete set null,
    created_at  timestamptz not null default now()
);

alter table public.nhif_batches enable row level security;

grant select on public.nhif_batches to anon, authenticated;
grant insert, delete on public.nhif_batches to authenticated;

-- Everyone (no login) can see the batches
create policy "nhif public read" on public.nhif_batches
    for select to anon, authenticated using (true);

-- Only lecturers can add, and only delete their own
create policy "nhif lecturer insert" on public.nhif_batches
    for insert to authenticated with check (
        uploaded_by = auth.uid()
        and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'lecturer'));

create policy "nhif lecturer delete" on public.nhif_batches
    for delete to authenticated using (uploaded_by = auth.uid());

-- Public bucket: documents up to 10 MB (PDF, Word, PowerPoint, Excel)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('eastc-nhif-batches', 'eastc-nhif-batches', true, 10485760, array[
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
])
on conflict (id) do update set
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Multiple files per NHIF batch (folder)
create table if not exists public.nhif_batch_files (
    id          uuid primary key default gen_random_uuid(),
    batch_id    uuid not null references public.nhif_batches(id) on delete cascade,
    file_name   text not null,
    file_path   text not null unique,
    file_type   text,
    uploaded_by uuid default auth.uid() references auth.users(id) on delete set null,
    created_at  timestamptz not null default now()
);

alter table public.nhif_batch_files enable row level security;
grant select on public.nhif_batch_files to anon, authenticated;
grant insert, delete on public.nhif_batch_files to authenticated;

drop policy if exists "nhif files table public read" on public.nhif_batch_files;
create policy "nhif files table public read" on public.nhif_batch_files
    for select to anon, authenticated using (true);

drop policy if exists "nhif files table lecturer insert" on public.nhif_batch_files;
create policy "nhif files table lecturer insert" on public.nhif_batch_files
    for insert to authenticated with check (
        uploaded_by = auth.uid()
        and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'lecturer')
    );

drop policy if exists "nhif files table lecturer delete" on public.nhif_batch_files;
create policy "nhif files table lecturer delete" on public.nhif_batch_files
    for delete to authenticated using (uploaded_by = auth.uid());

create policy "nhif files upload" on storage.objects
    for insert to authenticated with check (
        bucket_id = 'eastc-nhif-batches'
        and (storage.foldername(name))[1] = auth.uid()::text
        and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'lecturer'));

create policy "nhif files read own" on storage.objects
    for select to authenticated using (
        bucket_id = 'eastc-nhif-batches' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "nhif files delete own" on storage.objects
    for delete to authenticated using (
        bucket_id = 'eastc-nhif-batches' and (storage.foldername(name))[1] = auth.uid()::text);

