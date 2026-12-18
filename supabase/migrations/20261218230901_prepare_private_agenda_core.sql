create schema if not exists rafcell_agenda;
revoke all on schema rafcell_agenda from public, anon, authenticated;
grant usage on schema rafcell_agenda to service_role;
alter default privileges in schema rafcell_agenda revoke execute on functions from public;

create table rafcell_agenda.atendimentos (
  id uuid primary key default gen_random_uuid(),
  chave_requisicao uuid unique,
  calendario_origem text,
  evento_origem text,
  ical_origem text,
  inicio timestamptz not null,
  fim timestamptz not null,
  status text not null check (status in ('Reservado','Concluído','Cancelado','Não compareceu','Bloqueado')),
  cliente text,
  telefone text,
  email text,
  aparelho text,
  servico text,
  defeito text,
  local_atendimento text,
  retirada jsonb,
  solicitacao_alteracao jsonb,
  cancelado_em timestamptz,
  motivo_cancelamento text,
  metadados_legados_verificados boolean not null default false,
  atualizado_em timestamptz not null default now(),
  unique (calendario_origem, evento_origem),
  check (fim > inicio),
  exclude using gist (tstzrange(inicio, fim, '[)') with &&) where (status <> 'Cancelado')
);
alter table rafcell_agenda.atendimentos enable row level security;
revoke all on table rafcell_agenda.atendimentos from public, anon, authenticated;
grant select, insert, update, delete on table rafcell_agenda.atendimentos to service_role;

insert into rafcell_agenda.atendimentos (
  calendario_origem, evento_origem, ical_origem, inicio, fim, status,
  cliente, telefone, email, aparelho, servico, defeito, local_atendimento
)
select source_calendar_id, source_event_id, source_ical_uid, starts_at, ends_at, app_status,
  substring(description from '(?m)^Cliente: ([^\r\n]*)'),
  substring(description from '(?m)^Telefone: ([^\r\n]*)'),
  substring(description from '(?m)^Email: ([^\r\n]*)'),
  substring(description from '(?m)^Aparelho: ([^\r\n]*)'),
  substring(description from '(?m)^Servico: ([^\r\n]*)'),
  substring(description from '(?m)^Defeito: ([^\r\n]*)'),
  location
from rafcell_migration.calendar_snapshot
where app_status is not null and starts_at is not null and ends_at is not null
on conflict (calendario_origem, evento_origem) do nothing;

create function rafcell_agenda.validar_horario(p_inicio timestamptz, p_minutos integer)
returns void language plpgsql security invoker set search_path = pg_catalog, rafcell_agenda as $$
declare
  v_local timestamp := p_inicio at time zone 'America/Sao_Paulo';
  v_fim timestamp;
begin
  if p_inicio is null or p_minutos is null or p_minutos < 15
     or p_minutos > 255 or p_minutos % 15 <> 0 then
    raise exception 'Duração inválida';
  end if;
  v_fim := v_local + make_interval(mins => p_minutos);
  if p_inicio <= now() or v_local::date > (now() at time zone 'America/Sao_Paulo')::date + 30
     or extract(isodow from v_local) = 7
     or v_local::time < time '08:00'
     or extract(minute from v_local)::integer % 15 <> 0
     or extract(second from v_local) <> 0
     or v_fim::date <> v_local::date
     or v_fim::time > (case when extract(isodow from v_local)=6 then time '16:00' else time '18:00' end)
  then raise exception 'Horário fora do expediente'; end if;
end;
$$;

create function rafcell_agenda.reservar(
  p_chave uuid, p_inicio timestamptz, p_minutos integer,
  p_cliente text, p_telefone text, p_email text, p_aparelho text, p_servico text
) returns uuid language plpgsql security invoker set search_path = pg_catalog, rafcell_agenda as $$
declare
  v_id uuid;
begin
  if p_chave is null or p_inicio is null or p_minutos is null or p_minutos < 15
     or p_minutos > 255 or p_minutos % 15 <> 0
     or coalesce(trim(p_cliente),'') = '' or coalesce(trim(p_aparelho),'') = ''
     or coalesce(trim(p_servico),'') = ''
     or regexp_replace(coalesce(p_telefone,''),'[^0-9]','','g') !~ '^(55)?[1-9][0-9]9[0-9]{8}$'
  then raise exception 'Dados inválidos'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_chave::text, 0));
  select id into v_id from rafcell_agenda.atendimentos where chave_requisicao = p_chave;
  if v_id is not null then return v_id; end if;
  perform rafcell_agenda.validar_horario(p_inicio,p_minutos);
  insert into rafcell_agenda.atendimentos
    (chave_requisicao,inicio,fim,status,cliente,telefone,email,aparelho,servico)
  values (p_chave,p_inicio,p_inicio+make_interval(mins=>p_minutos),'Reservado',
    trim(p_cliente),trim(p_telefone),nullif(trim(p_email),''),trim(p_aparelho),trim(p_servico))
  returning id into v_id;
  return v_id;
end;
$$;

create function rafcell_agenda.remarcar(p_id uuid, p_inicio timestamptz)
returns boolean language plpgsql security invoker set search_path = pg_catalog, rafcell_agenda as $$
declare
  v_minutos integer;
begin
  select (extract(epoch from (fim-inicio))/60)::integer into v_minutos
    from rafcell_agenda.atendimentos where id=p_id and status='Reservado' for update;
  if not found then return false; end if;
  perform rafcell_agenda.validar_horario(p_inicio,v_minutos);
  update rafcell_agenda.atendimentos
     set inicio=p_inicio, fim=p_inicio+make_interval(mins=>v_minutos),
         solicitacao_alteracao=null, atualizado_em=now()
   where id=p_id;
  return true;
end;
$$;

create function rafcell_agenda.cancelar(p_id uuid, p_motivo text)
returns boolean language plpgsql security invoker set search_path = pg_catalog, rafcell_agenda as $$
begin
  update rafcell_agenda.atendimentos
     set status='Cancelado', cancelado_em=now(), motivo_cancelamento=left(coalesce(p_motivo,''),250),
         atualizado_em=now()
   where id=p_id and status='Reservado';
  return found;
end;
$$;
create function rafcell_agenda.finalizar(p_id uuid, p_status text)
returns boolean language plpgsql security invoker set search_path = pg_catalog, rafcell_agenda as $$
begin
  if p_status is null or p_status not in ('Concluído','Não compareceu') then
    raise exception 'Status inválido';
  end if;
  update rafcell_agenda.atendimentos set status=p_status, atualizado_em=now()
   where id=p_id and status='Reservado';
  return found;
end;
$$;
revoke all on all functions in schema rafcell_agenda from public, anon, authenticated;
grant execute on all functions in schema rafcell_agenda to service_role;
