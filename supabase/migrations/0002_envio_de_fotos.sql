-- Lens Hubb: envio de fotos, capa dos eventos e lista de fotógrafos para a administração.
-- Rode uma vez, depois do 0001_base.sql.
begin;

alter table public.eventos add column capa uuid references public.fotos (id) on delete set null;

create function public.foto_minha(p_foto uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.fotos f join public.eventos e on e.id = f.evento_id where f.id = p_foto and e.fotografo_id = auth.uid()) $$;
-- Vendida, ou com um pagamento em andamento. Pedido que ninguém pagou em 2 horas não prende a foto.
create function public.foto_vendida(p_foto uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.pedido_itens i join public.pedidos p on p.id = i.pedido_id
   where i.foto_id = p_foto and (p.situacao <> 'pendente' or p.criado_em > now() - interval '2 hours')) $$;
create function public.limpar_pedidos_abandonados() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.pedidos p using public.pedido_itens i
    where i.pedido_id = p.id and i.foto_id = old.id and p.situacao = 'pendente' and p.criado_em <= now() - interval '2 hours';
  return old;
end $$;
create trigger limpar_pedidos_abandonados before delete on public.fotos for each row execute function public.limpar_pedidos_abandonados();

-- Reserva o número da foto antes do envio dos arquivos.
create function public.nova_foto(p_evento uuid) returns table (id uuid, numero int)
language plpgsql security definer set search_path = '' as $$
declare v_numero int;
begin
  perform 1 from public.eventos e join public.fotografos f on f.id = e.fotografo_id
    where e.id = p_evento and e.fotografo_id = auth.uid() and f.situacao <> 'bloqueado' for update of e;
  if not found then raise exception 'Este evento não é seu ou sua página está bloqueada.'; end if;
  if (select count(*) from public.fotos x where x.evento_id = p_evento) >= 3000 then raise exception 'Cada evento aceita até 3.000 fotos.'; end if;
  select coalesce(max(x.numero), 0) + 1 into v_numero from public.fotos x where x.evento_id = p_evento;
  return query insert into public.fotos as n (evento_id, numero) values (p_evento, v_numero) returning n.id, n.numero;
end $$;

-- A foto só aparece no site quando o original e a prévia com marca d'água já chegaram.
create function public.foto_pronta(p_foto uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.eventos;
begin
  if not public.foto_minha(p_foto) then raise exception 'Esta foto não é sua.'; end if;
  select ev.* into e from public.eventos ev join public.fotos f on f.evento_id = ev.id where f.id = p_foto;
  if not exists (select 1 from storage.objects where bucket_id = 'originais' and name = e.fotografo_id || '/' || e.id || '/' || p_foto || '.jpg')
     or not exists (select 1 from storage.objects where bucket_id = 'previas' and name = e.id || '/' || p_foto || '.jpg') then
    raise exception 'O envio desta foto não terminou.'; end if;
  update public.fotos set pronta = true where id = p_foto;
  update public.eventos set capa = p_foto where id = e.id and capa is null;
end $$;

-- Se a foto de capa for apagada, a próxima foto do evento assume o lugar.
create function public.trocar_capa() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.eventos set capa = (select f.id from public.fotos f where f.evento_id = old.evento_id and f.pronta order by f.numero limit 1)
    where id = old.evento_id and (capa is null or capa = old.id);
  return old;
end $$;
create trigger trocar_capa after delete on public.fotos for each row execute function public.trocar_capa();

-- Troca os números e nomes marcados em uma foto.
create function public.marcar_foto(p_foto uuid, p_termos text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.foto_minha(p_foto) then raise exception 'Esta foto não é sua.'; end if;
  if coalesce(array_length(p_termos, 1), 0) > 40 then raise exception 'Use até 40 números ou nomes por foto.'; end if;
  delete from public.marcacoes where foto_id = p_foto;
  insert into public.marcacoes select distinct p_foto, left(trim(t), 80) from unnest(p_termos) t where trim(t) <> '';
end $$;

create function public.evento_tem_venda(p_evento uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.fotos f join public.eventos e on e.id = f.evento_id
   where e.id = p_evento and (e.fotografo_id = auth.uid() or public.eh_admin()) and public.foto_vendida(f.id)) $$;

create function public.admin_fotografos() returns table (id uuid, marca text, endereco text, cidade text, uf text, situacao text, recebe_pagamento boolean, criado_em timestamptz,
  nome text, telefone text, email text, eventos bigint, vendido bigint, comissao bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.eh_admin() then raise exception 'Só a administração pode ver isso.'; end if;
  return query select f.id, f.marca, f.endereco, f.cidade, f.uf, f.situacao, f.recebe_pagamento, f.criado_em, p.nome, p.telefone, u.email::text,
    (select count(*) from public.eventos e where e.fotografo_id = f.id),
    (select coalesce(sum(o.total), 0) from public.pedidos o where o.fotografo_id = f.id and o.situacao = 'pago'),
    (select coalesce(sum(o.comissao), 0) from public.pedidos o where o.fotografo_id = f.id and o.situacao = 'pago')
  from public.fotografos f join public.perfis p on p.id = f.id join auth.users u on u.id = f.id order by f.criado_em desc;
end $$;

-- Prévias: <evento>/<foto>.jpg. Só o dono envia, uma vez, e só apaga se a foto não foi vendida.
create function public.foto_da_previa(p_nome text) returns uuid language sql immutable set search_path = '' as
$$ select case when p_nome ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$' then substr(p_nome, 38, 36)::uuid end $$;
create function public.previa_minha(p_nome text) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.fotos f join public.eventos e on e.id = f.evento_id
   where f.id = public.foto_da_previa(p_nome) and e.fotografo_id = auth.uid() and e.tipo = 'publico' and p_nome = e.id || '/' || f.id || '.jpg') $$;

create policy "fotografo envia previas" on storage.objects for insert to authenticated with check (bucket_id = 'previas' and public.previa_minha(name));
create policy "fotografo ve as suas previas" on storage.objects for select to authenticated using (bucket_id = 'previas' and public.previa_minha(name));
create policy "fotografo apaga previas nao vendidas" on storage.objects for delete to authenticated
  using (bucket_id = 'previas' and public.previa_minha(name) and not public.foto_vendida(public.foto_da_previa(name)));
create policy "fotografo apaga originais nao vendidos" on storage.objects for delete to authenticated
  using (bucket_id = 'originais' and public.original_e_meu(name) and not public.foto_vendida(public.foto_do_arquivo(name)));

-- O número da foto agora vem do servidor.
revoke insert on public.fotos from authenticated;
drop policy "fotografo envia fotos" on public.fotos;

revoke execute on function public.limpar_pedidos_abandonados(), public.trocar_capa(), public.foto_minha(uuid), public.foto_vendida(uuid), public.nova_foto(uuid), public.foto_pronta(uuid), public.marcar_foto(uuid, text[]), public.evento_tem_venda(uuid),
  public.admin_fotografos(), public.foto_da_previa(text), public.previa_minha(text) from public, anon, authenticated;
grant execute on function public.foto_minha(uuid), public.foto_vendida(uuid), public.nova_foto(uuid), public.foto_pronta(uuid), public.marcar_foto(uuid, text[]), public.evento_tem_venda(uuid),
  public.admin_fotografos(), public.foto_da_previa(text), public.previa_minha(text) to authenticated;

commit;
