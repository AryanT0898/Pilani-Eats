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
    -- A pretend Razorpay: tests put its answers in extensions.replies, and requests are kept in extensions.calls.
    create schema extensions; create schema vault;
    create table vault.decrypted_secrets (id uuid default gen_random_uuid(), decrypted_secret text);
    create function vault.create_secret(s text) returns uuid language sql as $$ insert into vault.decrypted_secrets (decrypted_secret) values (s) returning id $$;
    create type extensions.http_header as (field text, value text);
    create type extensions.http_request as (method text, uri text, headers extensions.http_header[], content_type text, content text);
    create type extensions.http_response as (status int, content_type text, headers extensions.http_header[], content text);
    create table extensions.replies (path text primary key, status int, content text);
    create table extensions.calls (method text, uri text, auth text, content text);
    create function extensions.http_header(f text, v text) returns extensions.http_header language sql as $$ select f, v $$;
    create function extensions.http_set_curlopt(a text, b text) returns boolean language sql as $$ select true $$;
    create function extensions.http(r extensions.http_request) returns extensions.http_response language plpgsql as $$
    declare x extensions.http_response;
    begin
      insert into extensions.calls values (r.method, r.uri, (r.headers[1]).value, r.content);
      select status, 'application/json', null, content into x from extensions.replies where r.uri like '%/v1' || path;
      if not found then raise exception 'no network'; end if;
      return x;
    end $$;
    create function cron.schedule(text, text, text) returns void language sql as $$ $$;
  `);
  const read = (f: string) => readFileSync(new URL(`../supabase/${f}`, import.meta.url), "utf8");
  await db.exec(read("migrations/0001_core.sql"));
  await db.exec(read("migrations/0002_supabase.sql").replace("create extension if not exists pg_cron;", ""));
  await db.exec(read("migrations/0003_admin_rider.sql"));
  await db.exec(read("migrations/0004_razorpay.sql").replace("create extension if not exists http with schema extensions;", ""));
  await db.exec(read("migrations/0005_audit_fixes.sql"));
  await db.exec(read("migrations/0006_rider_approval.sql"));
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
