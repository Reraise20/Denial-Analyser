-- Place-of-service flags from the CMS fee schedule. Adds three empty columns. Changes nothing that exists.
alter table public.pfs_codes add column if not exists na text;     -- N = rarely/never in an office, F = rarely/never in a facility, NF = both
alter table public.pfs_codes add column if not exists na26 text;   -- the same for the modifier 26 row
alter table public.pfs_codes add column if not exists pctc text;   -- professional/technical indicator
