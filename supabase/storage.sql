-- Enable storage extension if not already enabled (usually enabled by default in Supabase)
-- create extension if not exists "storage";

-- Create the bucket 'avatars'
insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;

-- Set up RLS policies for the bucket
-- Allow public access to view files
create policy "Public Access"
  on storage.objects for select
  using ( bucket_id = 'avatars' );

-- Allow authenticated (or anon/public for this prototype) uploads
-- WARNING: In production, you might want to restrict this to authenticated users
create policy "Public Upload"
  on storage.objects for insert
  with check ( bucket_id = 'avatars' );
