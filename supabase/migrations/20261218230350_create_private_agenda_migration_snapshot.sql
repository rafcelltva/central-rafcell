create schema if not exists rafcell_migration;
revoke all on schema rafcell_migration from public, anon, authenticated;
grant usage on schema rafcell_migration to service_role;
create table rafcell_migration.calendar_snapshot (
 source_calendar_id text not null,
 source_event_id text not null,
 source_etag text,
 source_updated_at timestamptz,
 starts_at timestamptz,
 ends_at timestamptz,
 title text,
 description text,
 location text,
 calendar_status text,
 app_status text check (app_status in ('Reservado','Concluído','Cancelado','Não compareceu','Bloqueado')),
 status_reviewed_at timestamptz,
 snapshot_at timestamptz not null default now(),
 primary key (source_calendar_id, source_event_id)
);
alter table rafcell_migration.calendar_snapshot enable row level security;
revoke all on table rafcell_migration.calendar_snapshot from public, anon, authenticated;
grant select, insert, update, delete on table rafcell_migration.calendar_snapshot to service_role;
