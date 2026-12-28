import { PGlite } from "@electric-sql/pglite";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

/** A throwaway Postgres with stand-ins for the parts Supabase normally provides. */
export async function makeDb() {
  const db = new PGlite();
  await db.exec(`
    create role anon nologin; create role authenticated nologin;
    create schema auth; create schema storage; create schema realtime; create schema cron;
    grant usage on schema auth, storage, realtime to anon, authenticated;
    create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz, raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text);
    alter table storage.objects enable row level security;
    create table realtime.messages (id uuid default gen_random_uuid(), extension text, payload jsonb);
    alter table realtime.messages enable row level security;
    create function realtime.topic() returns text language sql stable as $$ select current_setting('test.topic', true) $$;
    grant select, insert, delete on storage.objects, realtime.messages to authenticated;
    create publication supabase_realtime;
    create function cron.schedule(text, text, text) returns void language sql as $$ $$;
  `);
  const read = (f: string) => readFileSync(new URL(`../supabase/${f}`, import.meta.url), "utf8");
  await db.exec(read("migrations/0001_core.sql"));
  await db.exec(read("migrations/0002_supabase.sql").replace("create extension if not exists pg_cron;", ""));
  await db.exec(read("migrations/0003_admin_rider.sql"));
  await db.exec(read("seed.sql"));

  const sql = async <T = Record<string, unknown>>(q: string, p: unknown[] = []) => (await db.query<T>(q, p)).rows;

  /** Run one statement exactly as a signed-in person (or a visitor) would. */
  const as = async <T = Record<string, unknown>>(uid: string | null, q: string, p: unknown[] = [], topic = "") =>
    db.transaction(async (tx) => {
      await tx.query("select set_config('test.uid', $1, true), set_config('test.topic', $2, true)", [uid ?? "", topic]);
      await tx.exec(`set local role ${uid ? "authenticated" : "anon"}`);
      return (await tx.query<T>(q, p)).rows;
    });

  const signUp = async (email: string, confirmed = true) => {
    const id = randomUUID();
    await sql("insert into auth.users values ($1, $2, $3, $4)", [id, email, confirmed ? new Date() : null, { full_name: email.split("@")[0] }]);
    return id;
  };
  return { db, sql, as, signUp };
}
