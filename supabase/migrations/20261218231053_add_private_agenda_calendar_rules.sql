create function rafcell_agenda.feriado(p_data date)
returns text language plpgsql immutable security invoker set search_path = pg_catalog as $$
declare
  y integer := extract(year from p_data)::integer;
  a integer; b integer; c integer; d integer; e integer; f integer;
  g integer; h integer; i integer; k integer; l integer; m integer; n integer;
  sexta date;
  nome text;
begin
  if p_data is null then return null; end if;
  nome := case to_char(p_data,'MM-DD')
    when '01-01' then 'Ano Novo' when '04-21' then 'Tiradentes'
    when '05-01' then 'Dia do Trabalho' when '06-13' then 'Santo Antônio'
    when '07-09' then 'Feriado estadual de SP' when '09-07' then 'Independência'
    when '10-12' then 'Nossa Senhora Aparecida' when '11-02' then 'Finados'
    when '11-15' then 'Proclamação da República' when '11-20' then 'Consciência Negra'
    when '12-25' then 'Natal' else null end;
  if nome is not null then return nome; end if;
  a:=y%19; b:=y/100; c:=y%100; d:=b/4; e:=b%4; f:=(b+8)/25;
  g:=(b-f+1)/3; h:=(19*a+b-d-g+15)%30; i:=c/4; k:=c%4;
  l:=(32+2*e+2*i-h-k)%7; m:=(a+11*h+22*l)/451; n:=h+l-7*m+114;
  sexta:=make_date(y,n/31,n%31+1)-2;
  if p_data=sexta then return 'Sexta-feira Santa'; end if;
  return null;
end;
$$;

create or replace function rafcell_agenda.validar_horario(p_inicio timestamptz, p_minutos integer)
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
     or rafcell_agenda.feriado(v_local::date) is not null
     or v_local::time < time '08:00'
     or extract(minute from v_local)::integer % 15 <> 0
     or extract(second from v_local) <> 0
     or v_fim::date <> v_local::date
     or v_fim::time > (case when extract(isodow from v_local)=6 then time '16:00' else time '18:00' end)
  then raise exception 'Horário fora do expediente'; end if;
end;
$$;

create function rafcell_agenda.visivel_no_historico(
  p_status text, p_cancelado_em timestamptz, p_agora timestamptz
) returns boolean language sql immutable security invoker set search_path = pg_catalog as $$
  select case when p_status in ('Concluído','Não compareceu') then false
    when p_status='Cancelado' then coalesce(p_cancelado_em<=p_agora and p_agora-p_cancelado_em<interval '5 days',false)
    else true end;
$$;
revoke all on all functions in schema rafcell_agenda from public, anon, authenticated;
grant execute on all functions in schema rafcell_agenda to service_role;
