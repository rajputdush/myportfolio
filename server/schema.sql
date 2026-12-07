CREATE TABLE IF NOT EXISTS messages (
 id text PRIMARY KEY, name text NOT NULL, email text NOT NULL, phone text NOT NULL,
 body text NOT NULL, created bigint NOT NULL, state text NOT NULL DEFAULT 'unread',
 source text NOT NULL, file_key text, filename text, size integer, attachments text
);
CREATE INDEX IF NOT EXISTS messages_by_time ON messages(created);
CREATE TABLE IF NOT EXISTS edits (id text PRIMARY KEY, data text, revision integer NOT NULL, rowid bigserial);
CREATE TABLE IF NOT EXISTS profile (section text PRIMARY KEY, data text NOT NULL, revision integer NOT NULL);
CREATE TABLE IF NOT EXISTS uploads (key text PRIMARY KEY, content bytea NOT NULL);
