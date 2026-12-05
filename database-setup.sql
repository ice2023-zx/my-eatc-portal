-- EASTC Learning Portal - Database setup for Timetable, Quizzes/Assignments, NHIF files, AI chat history
-- Run in Supabase SQL Editor. Safe to re-run (uses IF NOT EXISTS / ON CONFLICT where possible).

-- 1) Ensure 15 courses exist (real records). Inserts only when the code is not already present.
insert into public.courses (name, code)
select v.name, v.code
from (values
  ('Introduction to Computer Science', 'CS101'),
  ('Mathematics for Computing', 'MATH101'),
  ('Communication Skills', 'COM101'),
  ('Principles of Accounting', 'ACC101'),
  ('Statistics I', 'STAT101'),
  ('Statistics II', 'STAT201'),
  ('Programming Fundamentals', 'CS102'),
  ('Database Systems', 'CS201'),
  ('Web Development', 'CS202'),
  ('Operating Systems', 'CS203'),
  ('Computer Networks', 'CS204'),
  ('Information Systems Management', 'ICT201'),
  ('Research Methods', 'RES301'),
  ('Economics', 'ECO101'),
  ('Business Law', 'LAW101')
) as v(name, code)
where not exists (select 1 from public.courses c where upper(c.code) = upper(v.code));

-- 2) Timetable entries
create table if not exists public.timetable_entries (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  day_of_week text not null,
  start_time text not null,
  end_time text not null,
  venue text not null,
  lecturer_name text not null,
  created_at timestamptz not null default now()
);

alter table public.timetable_entries enable row level security;
grant select on public.timetable_entries to anon, authenticated;
grant insert, update, delete on public.timetable_entries to authenticated;

drop policy if exists "timetable public read" on public.timetable_entries;
create policy "timetable public read" on public.timetable_entries
  for select to anon, authenticated using (true);

drop policy if exists "timetable staff write" on public.timetable_entries;
create policy "timetable staff write" on public.timetable_entries
  for all to authenticated using (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','lecturer'))
  ) with check (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','lecturer'))
  );

-- 3) Quizzes / Assignments
create table if not exists public.assessments (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  type text not null check (type in ('quiz','assignment')),
  title text not null,
  description text,
  deadline timestamptz,
  total_marks numeric(6,2),
  created_at timestamptz not null default now()
);

alter table public.assessments enable row level security;
grant select on public.assessments to anon, authenticated;
grant insert, update, delete on public.assessments to authenticated;

drop policy if exists "assessments public read" on public.assessments;
create policy "assessments public read" on public.assessments
  for select to anon, authenticated using (true);

drop policy if exists "assessments staff write" on public.assessments;
create policy "assessments staff write" on public.assessments
  for all to authenticated using (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','lecturer'))
  ) with check (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','lecturer'))
  );

-- 4) Student submissions / marks (real records; looked up by registration number)
create table if not exists public.assessment_submissions (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.assessments(id) on delete cascade,
  registration_number text not null,
  status text not null default 'pending' check (status in ('pending','submitted','graded','missing')),
  marks numeric(6,2),
  submitted_at timestamptz,
  feedback text,
  created_at timestamptz not null default now(),
  unique (assessment_id, registration_number)
);

alter table public.assessment_submissions enable row level security;
grant select on public.assessment_submissions to anon, authenticated;
grant insert, update, delete on public.assessment_submissions to authenticated;

drop policy if exists "submissions public read" on public.assessment_submissions;
create policy "submissions public read" on public.assessment_submissions
  for select to anon, authenticated using (true);

drop policy if exists "submissions staff write" on public.assessment_submissions;
create policy "submissions staff write" on public.assessment_submissions
  for all to authenticated using (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','lecturer'))
  ) with check (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','lecturer'))
  );

-- 5) NHIF batch files (supports multiple files per batch/folder)
create table if not exists public.nhif_batch_files (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.nhif_batches(id) on delete cascade,
  file_name text not null,
  file_path text not null unique,
  file_type text,
  uploaded_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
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

-- 6) AI chat history (for logged-in users)
create table if not exists public.ai_chat_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content text not null,
  created_at timestamptz not null default now()
);

alter table public.ai_chat_messages enable row level security;
grant select, insert, delete on public.ai_chat_messages to authenticated;

drop policy if exists "ai chat own read" on public.ai_chat_messages;
create policy "ai chat own read" on public.ai_chat_messages
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "ai chat own insert" on public.ai_chat_messages;
create policy "ai chat own insert" on public.ai_chat_messages
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "ai chat own delete" on public.ai_chat_messages;
create policy "ai chat own delete" on public.ai_chat_messages
  for delete to authenticated using (user_id = auth.uid());

-- 7) Update NHIF storage bucket to allow common document types (run if bucket exists)
update storage.buckets
set allowed_mime_types = array[
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
],
file_size_limit = 10485760
where id = 'eastc-nhif-batches';

-- Storage read policy for public bucket files (if not already public)
drop policy if exists "nhif files public read" on storage.objects;
create policy "nhif files public read" on storage.objects
  for select to anon, authenticated using (bucket_id = 'eastc-nhif-batches');

-- 8) Sample timetable data (real DB records). Uses course codes to find IDs.
insert into public.timetable_entries (course_id, day_of_week, start_time, end_time, venue, lecturer_name)
select c.id, v.day_of_week, v.start_time, v.end_time, v.venue, v.lecturer_name
from (values
  ('CS101','Monday','08:00','10:00','Lab 1','Mr. John Mushi'),
  ('CS101','Wednesday','10:00','12:00','Lab 1','Mr. John Mushi'),
  ('MATH101','Tuesday','08:00','10:00','Room A2','Dr. Grace Kimaro'),
  ('MATH101','Thursday','08:00','10:00','Room A2','Dr. Grace Kimaro'),
  ('COM101','Monday','12:00','14:00','Room B1','Ms. Neema Kweka'),
  ('COM101','Friday','09:00','11:00','Room B1','Ms. Neema Kweka'),
  ('ACC101','Tuesday','10:00','12:00','Room C3','Mr. Peter Lema'),
  ('ACC101','Thursday','14:00','16:00','Room C3','Mr. Peter Lema'),
  ('STAT101','Wednesday','08:00','10:00','Room A1','Dr. Asha Mwita'),
  ('STAT101','Friday','11:00','13:00','Room A1','Dr. Asha Mwita'),
  ('STAT201','Monday','14:00','16:00','Room A1','Dr. Asha Mwita'),
  ('STAT201','Thursday','10:00','12:00','Room A1','Dr. Asha Mwita'),
  ('CS102','Tuesday','12:00','14:00','Lab 2','Mr. John Mushi'),
  ('CS102','Friday','14:00','16:00','Lab 2','Mr. John Mushi'),
  ('CS201','Wednesday','12:00','14:00','Lab 3','Ms. Rehema Salehe'),
  ('CS201','Thursday','12:00','14:00','Lab 3','Ms. Rehema Salehe'),
  ('CS202','Monday','10:00','12:00','Lab 2','Mr. Kelvin Mlay'),
  ('CS202','Wednesday','14:00','16:00','Lab 2','Mr. Kelvin Mlay'),
  ('CS203','Tuesday','14:00','16:00','Room D1','Eng. Sarah Nnko'),
  ('CS203','Friday','08:00','10:00','Room D1','Eng. Sarah Nnko'),
  ('CS204','Thursday','16:00','18:00','Lab 1','Eng. Sarah Nnko'),
  ('CS204','Monday','16:00','18:00','Lab 1','Eng. Sarah Nnko'),
  ('ICT201','Wednesday','16:00','18:00','Room B2','Mr. Kelvin Mlay'),
  ('ICT201','Friday','12:00','14:00','Room B2','Mr. Kelvin Mlay'),
  ('RES301','Tuesday','16:00','18:00','Room C1','Dr. Grace Kimaro'),
  ('RES301','Thursday','08:00','09:00','Room C1','Dr. Grace Kimaro'),
  ('ECO101','Monday','07:00','09:00','Room B3','Mr. Peter Lema'),
  ('ECO101','Wednesday','07:00','08:00','Room B3','Mr. Peter Lema'),
  ('LAW101','Friday','16:00','18:00','Room C2','Ms. Neema Kweka'),
  ('LAW101','Tuesday','07:00','08:00','Room C2','Ms. Neema Kweka')
) as v(code, day_of_week, start_time, end_time, venue, lecturer_name)
join public.courses c on c.code = v.code
where not exists (select 1 from public.timetable_entries);

-- 9) Sample assessments (real DB records)
insert into public.assessments (course_id, type, title, description, deadline, total_marks)
select c.id, v.type, v.title, v.description, v.deadline::timestamptz, v.total_marks
from (values
  ('STAT101','quiz','Quiz 1: Descriptive Statistics','Measures of central tendency and dispersion.','2027-01-15 23:59:00+03',20),
  ('STAT101','assignment','Assignment 1: Data Summary Report','Collect and summarize a small dataset using tables and charts.','2027-01-20 23:59:00+03',30),
  ('STAT201','quiz','Quiz 1: Probability Basics','Probability rules and random variables.','2027-01-18 23:59:00+03',20),
  ('MATH101','assignment','Assignment 1: Linear Equations','Solve and explain linear equation problems.','2027-01-22 23:59:00+03',25),
  ('CS101','quiz','Quiz 1: Computer Basics','Hardware, software, and data representation.','2027-01-16 23:59:00+03',15),
  ('CS102','assignment','Assignment 1: Programming Exercises','Write basic programs using variables, loops, and functions.','2027-01-25 23:59:00+03',30),
  ('COM101','assignment','Assignment 1: Academic Writing','Write a one-page academic reflection.','2027-01-19 23:59:00+03',20),
  ('ACC101','quiz','Quiz 1: Accounting Principles','Basic accounting concepts and records.','2027-01-17 23:59:00+03',20),
  ('CS201','assignment','Assignment 1: ER Diagram','Design an ER diagram for a sample system.','2027-01-28 23:59:00+03',30),
  ('CS202','quiz','Quiz 1: HTML & CSS','Web fundamentals and layout basics.','2027-01-21 23:59:00+03',15)
) as v(code, type, title, description, deadline, total_marks)
join public.courses c on c.code = v.code
where not exists (select 1 from public.assessments);



