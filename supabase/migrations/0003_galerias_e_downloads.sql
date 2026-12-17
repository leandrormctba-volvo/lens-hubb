-- Lens Hubb: galerias privadas com senha e download do original depois da compra.
-- Rode uma vez, depois do 0002_envio_de_fotos.sql.
begin;

-- Evento privado não aparece para o público, nem o nome dele.
drop policy "publico ve eventos no ar" on public.eventos;
create policy "publico ve eventos no ar" on public.eventos for select
  using ((tipo = 'publico' and public.evento_no_ar(id)) or fotografo_id = auth.uid() or public.eh_admin());

-- A galeria mostra todas as fotos do evento (inclusive as enviadas depois) ou só as escolhidas.
alter table public.galerias add column todas boolean not null default false;
grant select (todas) on public.galerias to authenticated;

-- Quem acerta a senha recebe um acesso que vale 12 horas. Nenhuma permissão para o site: só as funções usam.
create table public.galeria_acessos (
  id uuid primary key default gen_random_uuid(),
  galeria_id uuid not null references public.galerias (id) on delete cascade,
  vence_em timestamptz not null default now() + interval '12 hours'
);
create index on public.galeria_acessos (galeria_id);
alter table public.galeria_acessos enable row level security;
revoke all on public.galeria_acessos from anon, authenticated;
grant all on public.galeria_acessos to service_role;

create function public.foto_na_galeria(p_galeria uuid, p_foto uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.galerias g join public.fotos f on f.evento_id = g.evento_id
   where g.id = p_galeria and f.id = p_foto and f.pronta
     and (g.todas or exists (select 1 from public.galeria_fotos x where x.galeria_id = g.id and x.foto_id = f.id))) $$;

-- Devolve a galeria de um acesso que ainda vale.
create function public.galeria_do_acesso(p_acesso uuid) returns uuid language sql stable security definer set search_path = '' as
$$ select g.id from public.galeria_acessos a join public.galerias g on g.id = a.galeria_id
   where a.id = p_acesso and a.vence_em > now() and public.evento_no_ar(g.evento_id) $$;

-- ================= Fotógrafo =================
drop function public.criar_galeria(uuid, text, text, uuid[]);
-- p_numeros vazio (null) = todas as fotos do evento.
create function public.criar_galeria(p_evento uuid, p_cliente text, p_senha text, p_numeros int[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid; v_qtd int;
begin
  if not public.evento_meu(p_evento) then raise exception 'Este evento não é seu.'; end if;
  if (select tipo from public.eventos where id = p_evento) <> 'privado' then raise exception 'Este evento não é uma galeria privada.'; end if;
  if length(trim(coalesce(p_cliente, ''))) not between 2 and 120 then raise exception 'Digite o nome do cliente.'; end if;
  if length(trim(coalesce(p_senha, ''))) not between 6 and 60 then raise exception 'Use uma senha com 6 a 60 caracteres.'; end if;
  if (select count(*) from public.galerias where evento_id = p_evento) >= 300 then raise exception 'Cada evento aceita até 300 acessos.'; end if;
  insert into public.galerias (evento_id, cliente, senha_hash, todas)
    values (p_evento, trim(p_cliente), extensions.crypt(trim(p_senha), extensions.gen_salt('bf', 10)), p_numeros is null) returning id into v;
  if p_numeros is not null then
    insert into public.galeria_fotos select v, f.id from public.fotos f where f.evento_id = p_evento and f.numero = any (p_numeros);
    get diagnostics v_qtd = row_count;
    if v_qtd = 0 then raise exception 'Nenhuma foto do evento tem esses números.'; end if;
  end if;
  return v;
end $$;

-- A senha nunca é mostrada de novo. Trocar a senha também fecha os acessos abertos e destrava a galeria.
create function public.trocar_senha_galeria(p_galeria uuid, p_senha text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.galerias g where g.id = p_galeria and public.evento_meu(g.evento_id)) then raise exception 'Esta galeria não é sua.'; end if;
  if length(trim(coalesce(p_senha, ''))) not between 6 and 60 then raise exception 'Use uma senha com 6 a 60 caracteres.'; end if;
  update public.galerias set senha_hash = extensions.crypt(trim(p_senha), extensions.gen_salt('bf', 10)) where id = p_galeria;
  delete from public.galeria_acessos where galeria_id = p_galeria;
  delete from public.galeria_tentativas where galeria_id = p_galeria;
end $$;

create function public.galerias_do_evento(p_evento uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.evento_meu(p_evento) then raise exception 'Este evento não é seu.'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'cliente', g.cliente, 'todas', g.todas, 'criado_em', g.criado_em,
      'fotos', case when g.todas then (select count(*) from public.fotos f where f.evento_id = g.evento_id and f.pronta)
        else (select count(*) from public.galeria_fotos x join public.fotos f on f.id = x.foto_id where x.galeria_id = g.id and f.pronta) end,
      'selecoes', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'recado', s.recado, 'atendida', s.atendida, 'criado_em', s.criado_em,
          'numeros', (select coalesce(jsonb_agg(f.numero order by f.numero), '[]') from public.fotos f where f.id = any (s.fotos))) order by s.id desc), '[]')
        from public.selecoes s where s.galeria_id = g.id)) order by g.criado_em desc), '[]')
    from public.galerias g where g.evento_id = p_evento);
end $$;

-- ================= Cliente da galeria =================
-- Depois de 10 senhas erradas em 15 minutos, a galeria trava por um tempo.
create or replace function public.abrir_galeria(p_galeria uuid, p_senha text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare g public.galerias; v uuid;
begin
  select * into g from public.galerias where id = p_galeria for update;
  if not found or not public.evento_no_ar(g.evento_id) then return jsonb_build_object('ok', false, 'motivo', 'senha'); end if;
  if (select count(*) from public.galeria_tentativas where galeria_id = g.id and em > now() - interval '15 minutes') >= 10 then
    return jsonb_build_object('ok', false, 'motivo', 'espere'); end if;
  if extensions.crypt(trim(coalesce(p_senha, '')), g.senha_hash) <> g.senha_hash then
    insert into public.galeria_tentativas (galeria_id) values (g.id);
    return jsonb_build_object('ok', false, 'motivo', 'senha'); end if;
  delete from public.galeria_acessos where galeria_id = g.id and vence_em <= now();
  delete from public.galeria_tentativas where galeria_id = g.id and em <= now() - interval '15 minutes';
  insert into public.galeria_acessos (galeria_id) values (g.id) returning id into v;
  return jsonb_build_object('ok', true, 'acesso', v);
end $$;

create function public.ver_galeria(p_acesso uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('galeria', g.id, 'cliente', g.cliente, 'evento', e.id, 'titulo', e.titulo, 'data', e.data, 'marca', p.marca,
    'fotos', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'numero', f.numero) order by f.numero), '[]') from public.fotos f where f.evento_id = e.id and public.foto_na_galeria(g.id, f.id)))
  from public.galerias g join public.eventos e on e.id = g.evento_id join public.fotografos p on p.id = e.fotografo_id
  where g.id = public.galeria_do_acesso(p_acesso)
$$;

drop function public.enviar_selecao(uuid, text, uuid[], text);
create function public.enviar_selecao(p_acesso uuid, p_fotos uuid[], p_recado text) returns void
language plpgsql security definer set search_path = '' as $$
declare g uuid; v uuid[];
begin
  g := public.galeria_do_acesso(p_acesso);
  if g is null then raise exception 'Seu acesso venceu. Digite a senha de novo.'; end if;
  perform 1 from public.galerias where id = g for update;
  if (select count(*) from public.selecoes where galeria_id = g) >= 50 then raise exception 'Esta galeria já recebeu muitas seleções. Fale com o fotógrafo.'; end if;
  select array_agg(distinct x) into v from unnest(p_fotos[1:3000]) x where public.foto_na_galeria(g, x);
  if v is null then raise exception 'Escolha pelo menos uma foto.'; end if;
  insert into public.selecoes (galeria_id, fotos, recado) values (g, v, left(trim(coalesce(p_recado, '')), 500));
end $$;

-- ================= Compra =================
-- As fotos de uma compra paga, com o caminho do original. Vale mesmo se o evento sair do ar depois.
create function public.meu_pedido(p_pedido bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'total', p.total, 'pago_em', p.pago_em, 'marca', fo.marca, 'fotos',
    (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'numero', f.numero, 'evento', e.id, 'titulo', e.titulo, 'valor', i.valor, 'arquivo', e.fotografo_id || '/' || e.id || '/' || f.id || '.jpg') order by e.titulo, f.numero), '[]')
     from public.pedido_itens i join public.fotos f on f.id = i.foto_id join public.eventos e on e.id = f.evento_id where i.pedido_id = p.id))
  from public.pedidos p join public.fotografos fo on fo.id = p.fotografo_id
  where p.id = p_pedido and p.comprador_id = auth.uid() and p.situacao = 'pago'
$$;

-- ================= Arquivos =================
-- Prévias de evento privado: balde "galerias", fechado, no caminho <evento>/<foto>.jpg.
create function public.previa_privada_minha(p_nome text) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.fotos f join public.eventos e on e.id = f.evento_id
   where f.id = public.foto_da_previa(p_nome) and e.fotografo_id = auth.uid() and e.tipo = 'privado' and p_nome = e.id || '/' || f.id || '.jpg') $$;

-- O site manda o acesso no cabeçalho x-galeria. Sem acesso válido, ou com foto de outra galeria, nada sai.
create function public.previa_da_galeria(p_nome text) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare h text := nullif(current_setting('request.headers', true), '')::json ->> 'x-galeria';
begin
  if h is null or h !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then return false; end if;
  return exists (select 1 from public.fotos f where f.id = public.foto_da_previa(p_nome) and p_nome = f.evento_id || '/' || f.id || '.jpg'
    and public.foto_na_galeria(public.galeria_do_acesso(h::uuid), f.id));
end $$;

create policy "fotografo envia previas privadas" on storage.objects for insert to authenticated with check (bucket_id = 'galerias' and public.previa_privada_minha(name));
create policy "fotografo ve as suas previas privadas" on storage.objects for select to authenticated using (bucket_id = 'galerias' and public.previa_privada_minha(name));
create policy "fotografo apaga as suas previas privadas" on storage.objects for delete to authenticated using (bucket_id = 'galerias' and public.previa_privada_minha(name));
create policy "cliente ve a galeria com a senha" on storage.objects for select to anon, authenticated using (bucket_id = 'galerias' and public.previa_da_galeria(name));

create or replace function public.foto_pronta(p_foto uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.eventos;
begin
  if not public.foto_minha(p_foto) then raise exception 'Esta foto não é sua.'; end if;
  select ev.* into e from public.eventos ev join public.fotos f on f.evento_id = ev.id where f.id = p_foto;
  if not exists (select 1 from storage.objects where bucket_id = 'originais' and name = e.fotografo_id || '/' || e.id || '/' || p_foto || '.jpg')
     or not exists (select 1 from storage.objects where bucket_id = case when e.tipo = 'privado' then 'galerias' else 'previas' end and name = e.id || '/' || p_foto || '.jpg') then
    raise exception 'O envio desta foto não terminou.'; end if;
  update public.fotos set pronta = true where id = p_foto;
  update public.eventos set capa = p_foto where id = e.id and capa is null;
end $$;

-- ================= Permissões =================
revoke execute on function public.foto_na_galeria(uuid, uuid), public.galeria_do_acesso(uuid), public.criar_galeria(uuid, text, text, int[]), public.trocar_senha_galeria(uuid, text),
  public.galerias_do_evento(uuid), public.ver_galeria(uuid), public.enviar_selecao(uuid, uuid[], text), public.meu_pedido(bigint), public.previa_privada_minha(text),
  public.previa_da_galeria(text) from public, anon, authenticated;
grant execute on function public.criar_galeria(uuid, text, text, int[]), public.trocar_senha_galeria(uuid, text), public.galerias_do_evento(uuid), public.meu_pedido(bigint),
  public.previa_privada_minha(text) to authenticated;
grant execute on function public.ver_galeria(uuid), public.enviar_selecao(uuid, uuid[], text), public.previa_da_galeria(text) to anon, authenticated;

commit;
