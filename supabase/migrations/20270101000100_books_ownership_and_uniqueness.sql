-- If any existing row breaks these rules, the whole migration fails and changes nothing.
begin;

-- Every book belongs to the signed-in user who added it
alter table public.books
    alter column user_id set default auth.uid(),
    alter column user_id set not null;

-- The app always sets these, and search relies on them
alter table public.books
    alter column title set not null,
    alter column authors set not null,
    alter column isbn set not null;

-- ISBNs were unique across all users, so only one person could own each book.
-- user_id comes first so the index also serves the per-user policies.
alter table public.books
    drop constraint books_isbn_key,
    add constraint books_user_id_isbn_key unique (user_id, isbn);

commit;
