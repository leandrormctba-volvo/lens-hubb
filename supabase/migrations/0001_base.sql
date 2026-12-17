-- Lens Hubb: banco de dados e regras de segurança.
-- Como usar: no Supabase, abra "SQL Editor", cole este arquivo inteiro e clique em "Run" (uma vez só).
-- Regra geral: tudo começa fechado. Cada permissão é aberta de propósito, abaixo.
-- Valores em centavos (1990 = R$ 19,90), para nunca ter erro de arredondamento.

begin;

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- ================= Tabelas =================
create table public.configuracoes (
  id int primary key default 1 check (id = 1),
  comissao_pct numeric(5,2) not null default 10 check (comissao_pct between 0 and 50)
);
insert into public.configuracoes default values;

create table public.perfis (
  id uuid primary key references auth.users (id) on delete cascade,
  nome text not null default '' check (length(nome) <= 120),
  telefone text not null default '' check (length(telefone) <= 30),
  papel text not null default 'cliente' check (papel in ('cliente', 'fotografo', 'admin')),
  criado_em timestamptz not null default now()
);

create table public.fotografos (
  id uuid primary key references public.perfis (id) on delete restrict,
  marca text not null check (length(marca) between 3 and 60),
  endereco text not null unique check (endereco ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(endereco) <= 60),
  cidade text not null check (length(cidade) between 2 and 80),
  uf text not null check (uf ~ '^[A-Z]{2}$'),
  bio text not null default '' check (length(bio) <= 160),
  situacao text not null default 'pendente' check (situacao in ('pendente', 'ativo', 'bloqueado')),
  recebe_pagamento boolean not null default false,
  preco int not null default 1990 check (preco between 100 and 100000),
  preco_pacote int not null default 5990,
  criado_em timestamptz not null default now(),
  check (preco_pacote between preco and 1000000)
);

-- Credenciais do Mercado Pago de cada fotógrafo. Só o servidor lê: não existe nenhuma permissão para o site.
create table public.contas_pagamento (
  fotografo_id uuid primary key references public.fotografos (id) on delete cascade,
  mp_usuario text not null,
  access_token text not null,
  refresh_token text not null,
  expira_em timestamptz not null
);

create table public.eventos (
  id uuid primary key default gen_random_uuid(),
  fotografo_id uuid not null references public.fotografos (id) on delete restrict,
  titulo text not null check (length(titulo) between 4 and 120),
  tipo text not null check (tipo in ('publico', 'privado')),
  categoria text not null check (length(categoria) <= 40),
  data date not null,
  local text not null default '' check (length(local) <= 120),
  cidade text not null check (length(cidade) between 2 and 80),
  uf text not null check (uf ~ '^[A-Z]{2}$'),
  preco int not null check (preco between 100 and 100000),
  preco_pacote int not null,
  oculto boolean not null default false,        -- o fotógrafo escolhe
  removido boolean not null default false,      -- só a administração muda
  criado_em timestamptz not null default now(),
  check (preco_pacote between preco and 1000000)
);
create index on public.eventos (fotografo_id);
create index on public.eventos (data desc);

create table public.fotos (
  id uuid primary key default gen_random_uuid(),
  evento_id uuid not null references public.eventos (id) on delete cascade,
  numero int not null check (numero > 0),
  pronta boolean not null default false,        -- o servidor marca depois de gerar a prévia com marca d'água
  criado_em timestamptz not null default now(),
  unique (evento_id, numero)
);

-- Números de peito e nomes ligados às fotos. É dado pessoal: o público só consulta pela busca, nunca a lista.
create table public.marcacoes (
  foto_id uuid not null references public.fotos (id) on delete cascade,
  termo text not null check (length(termo) between 1 and 80),
  primary key (foto_id, termo)
);

create table public.galerias (
  id uuid primary key default gen_random_uuid(),
  evento_id uuid not null references public.eventos (id) on delete cascade,
  cliente text not null check (length(cliente) between 2 and 120),
  senha_hash text not null,
  criado_em timestamptz not null default now()
);
create index on public.galerias (evento_id);
create table public.galeria_fotos (
  galeria_id uuid not null references public.galerias (id) on delete cascade,
  foto_id uuid not null references public.fotos (id) on delete cascade,
  primary key (galeria_id, foto_id)
);
create table public.galeria_tentativas (
  galeria_id uuid not null references public.galerias (id) on delete cascade,
  em timestamptz not null default now()
);
create index on public.galeria_tentativas (galeria_id, em);
create table public.selecoes (
  id bigint generated always as identity primary key,
  galeria_id uuid not null references public.galerias (id) on delete cascade,
  fotos uuid[] not null,
  recado text not null default '' check (length(recado) <= 500),
  atendida boolean not null default false,
  criado_em timestamptz not null default now()
);

-- Um pedido tem fotos de um único fotógrafo, porque o pagamento é dividido entre ele e a Lens Hubb.
create table public.pedidos (
  id bigint generated always as identity (start with 1001) primary key,
  comprador_id uuid not null references public.perfis (id) on delete restrict,
  comprador_nome text not null,
  comprador_email text not null,
  fotografo_id uuid not null references public.fotografos (id) on delete restrict,
  total int not null check (total > 0),
  comissao_pct numeric(5,2) not null,
  comissao int not null check (comissao >= 0 and comissao <= total),
  situacao text not null default 'pendente' check (situacao in ('pendente', 'pago', 'devolvido')),
  pagamento_id text unique,
  criado_em timestamptz not null default now(),
  pago_em timestamptz
);
create index on public.pedidos (comprador_id);
create index on public.pedidos (fotografo_id);
create table public.pedido_itens (
  pedido_id bigint not null references public.pedidos (id) on delete cascade,
  foto_id uuid not null references public.fotos (id) on delete restrict,   -- foto vendida não pode ser apagada
  valor int not null check (valor >= 0),
  primary key (pedido_id, foto_id)
);
create index on public.pedido_itens (foto_id);

-- ================= Funções de apoio =================
create function public.eh_admin() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.perfis where id = auth.uid() and papel = 'admin') $$;

create function public.evento_no_ar(p_evento uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.eventos e join public.fotografos f on f.id = e.fotografo_id
   where e.id = p_evento and not e.oculto and not e.removido and f.situacao = 'ativo') $$;

create function public.evento_meu(p_evento uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.eventos where id = p_evento and fotografo_id = auth.uid()) $$;

create function public.comprei(p_foto uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.pedido_itens i join public.pedidos p on p.id = i.pedido_id
   where i.foto_id = p_foto and p.comprador_id = auth.uid() and p.situacao = 'pago') $$;

-- Toda conta nova nasce como cliente, mesmo que alguém tente mandar outro papel no cadastro.
create function public.ao_criar_conta() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.perfis (id, nome, telefone)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'nome', new.raw_user_meta_data ->> 'full_name', ''), 120),
          left(coalesce(new.raw_user_meta_data ->> 'telefone', ''), 30));
  return new;
end $$;
create trigger ao_criar_conta after insert on auth.users for each row execute function public.ao_criar_conta();

-- ================= Ações do site =================
create function public.virar_fotografo(p_marca text, p_endereco text, p_cidade text, p_uf text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.'; end if;
  if (select papel from public.perfis where id = auth.uid()) is distinct from 'cliente' then raise exception 'Esta conta não pode virar fotógrafo.'; end if;
  insert into public.fotografos (id, marca, endereco, cidade, uf) values (auth.uid(), trim(p_marca), p_endereco, trim(p_cidade), upper(p_uf));
  update public.perfis set papel = 'fotografo' where id = auth.uid();
end $$;

create function public.admin_situacao_fotografo(p_fotografo uuid, p_situacao text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.eh_admin() then raise exception 'Só a administração pode fazer isso.'; end if;
  update public.fotografos set situacao = p_situacao where id = p_fotografo;
end $$;

create function public.admin_remover_evento(p_evento uuid, p_removido boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.eh_admin() then raise exception 'Só a administração pode fazer isso.'; end if;
  update public.eventos set removido = p_removido where id = p_evento;
end $$;

-- Busca por número ou nome. Devolve só as fotos, sem mostrar quem mais foi marcado.
create function public.buscar_fotos(p_evento uuid, p_termo text) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select distinct f.id from public.fotos f join public.marcacoes m on m.foto_id = f.id join public.eventos e on e.id = f.evento_id
  where f.evento_id = p_evento and f.pronta and e.tipo = 'publico' and public.evento_no_ar(p_evento)
    and case when trim(p_termo) ~ '^[0-9]+$' then m.termo = trim(p_termo)
             else length(trim(p_termo)) >= 3 and strpos(lower(m.termo), lower(trim(p_termo))) > 0 end
$$;

-- O preço é sempre calculado aqui, no servidor. O site só manda quais fotos a pessoa quer.
create function public.criar_pedido(p_fotos uuid[]) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_ids uuid[]; v_qtd int; v_fotografo uuid; v_total int; v_pct numeric; v_pedido bigint;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta para comprar.'; end if;
  select array_agg(distinct x) into v_ids from unnest(p_fotos) x where x is not null;
  v_qtd := coalesce(array_length(v_ids, 1), 0);
  if v_qtd not between 1 and 300 then raise exception 'Escolha de 1 a 300 fotos.'; end if;
  if (select count(*) from public.fotos f join public.eventos e on e.id = f.evento_id
      where f.id = any (v_ids) and f.pronta and e.tipo = 'publico' and public.evento_no_ar(e.id)) <> v_qtd then
    raise exception 'Alguma foto não está mais à venda. Atualize o carrinho.'; end if;
  if (select count(distinct e.fotografo_id) from public.fotos f join public.eventos e on e.id = f.evento_id where f.id = any (v_ids)) > 1 then
    raise exception 'Faça um pagamento para cada fotógrafo.'; end if;
  if exists (select 1 from unnest(v_ids) x where public.comprei(x)) then raise exception 'Você já comprou alguma dessas fotos.'; end if;
  select e.fotografo_id into v_fotografo from public.fotos f join public.eventos e on e.id = f.evento_id where f.id = v_ids[1];
  if not (select recebe_pagamento from public.fotografos where id = v_fotografo) then raise exception 'Este fotógrafo ainda não está recebendo pagamentos.'; end if;

  select comissao_pct into v_pct from public.configuracoes;
  select sum(case when n >= 4 then least(n * preco, preco_pacote) else n * preco end) into v_total
  from (select e.preco, e.preco_pacote, count(*)::int n from public.fotos f join public.eventos e on e.id = f.evento_id where f.id = any (v_ids) group by e.id) g;

  insert into public.pedidos (comprador_id, comprador_nome, comprador_email, fotografo_id, total, comissao_pct, comissao)
  select auth.uid(), p.nome, coalesce(u.email, ''), v_fotografo, v_total, v_pct, round(v_total * v_pct / 100)
  from public.perfis p join auth.users u on u.id = p.id where p.id = auth.uid()
  returning id into v_pedido;

  -- No pacote, divide o valor entre as fotos; os centavos que sobram vão para as primeiras.
  insert into public.pedido_itens (pedido_id, foto_id, valor)
  select v_pedido, id, linha / n + case when pos <= linha % n then 1 else 0 end
  from (select f.id, count(*) over w::int n, row_number() over (partition by e.id order by f.numero) pos,
          case when count(*) over w >= 4 then least(count(*) over w * e.preco, e.preco_pacote) else count(*) over w * e.preco end linha
        from public.fotos f join public.eventos e on e.id = f.evento_id where f.id = any (v_ids) window w as (partition by e.id)) t;
  return v_pedido;
end $$;

-- Chamada só pelo servidor, depois de confirmar o pagamento com o Mercado Pago. Pode repetir sem problema.
create function public.confirmar_pagamento(p_pedido bigint, p_pagamento text, p_valor int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v public.pedidos;
begin
  select * into v from public.pedidos where id = p_pedido for update;
  if not found then raise exception 'Pedido não encontrado.'; end if;
  if p_valor is distinct from v.total then raise exception 'O valor pago não confere com o pedido.'; end if;
  if v.situacao <> 'pendente' then return v.pagamento_id = p_pagamento; end if;
  update public.pedidos set situacao = 'pago', pagamento_id = p_pagamento, pago_em = now() where id = p_pedido;
  return true;
end $$;

-- ================= Galerias privadas =================
create function public.criar_galeria(p_evento uuid, p_cliente text, p_senha text, p_fotos uuid[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  if not public.evento_meu(p_evento) then raise exception 'Este evento não é seu.'; end if;
  if (select tipo from public.eventos where id = p_evento) <> 'privado' then raise exception 'Este evento não é uma galeria privada.'; end if;
  if length(trim(coalesce(p_senha, ''))) < 6 then raise exception 'Use uma senha com 6 ou mais caracteres.'; end if;
  insert into public.galerias (evento_id, cliente, senha_hash) values (p_evento, trim(p_cliente), extensions.crypt(trim(p_senha), extensions.gen_salt('bf', 10))) returning id into v;
  insert into public.galeria_fotos select v, f.id from public.fotos f where f.evento_id = p_evento and f.id = any (p_fotos);
  return v;
end $$;

-- Depois de 10 senhas erradas em 15 minutos, a galeria trava por um tempo.
create function public.abrir_galeria(p_galeria uuid, p_senha text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare g public.galerias;
begin
  select * into g from public.galerias where id = p_galeria for update;
  if not found or not public.evento_no_ar(g.evento_id) then return jsonb_build_object('ok', false, 'motivo', 'senha'); end if;
  if (select count(*) from public.galeria_tentativas where galeria_id = g.id and em > now() - interval '15 minutes') >= 10 then
    return jsonb_build_object('ok', false, 'motivo', 'espere'); end if;
  if extensions.crypt(trim(coalesce(p_senha, '')), g.senha_hash) <> g.senha_hash then
    insert into public.galeria_tentativas (galeria_id) values (g.id);
    return jsonb_build_object('ok', false, 'motivo', 'senha'); end if;
  return jsonb_build_object('ok', true, 'cliente', g.cliente, 'evento', g.evento_id, 'fotos',
    (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'numero', f.numero) order by f.numero), '[]') from public.galeria_fotos gf join public.fotos f on f.id = gf.foto_id where gf.galeria_id = g.id and f.pronta));
end $$;

create function public.enviar_selecao(p_galeria uuid, p_senha text, p_fotos uuid[], p_recado text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r jsonb; v uuid[];
begin
  r := public.abrir_galeria(p_galeria, p_senha);
  if not (r ->> 'ok')::boolean then return r; end if;
  select array_agg(foto_id) into v from public.galeria_fotos where galeria_id = p_galeria and foto_id = any (p_fotos);
  if v is null then return jsonb_build_object('ok', false, 'motivo', 'vazia'); end if;
  insert into public.selecoes (galeria_id, fotos, recado) values (p_galeria, v, left(coalesce(p_recado, ''), 500));
  return jsonb_build_object('ok', true);
end $$;

-- ================= Permissões =================
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename in
    ('configuracoes','perfis','fotografos','contas_pagamento','eventos','fotos','marcacoes','galerias','galeria_fotos','galeria_tentativas','selecoes','pedidos','pedido_itens') loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

grant select on public.configuracoes, public.fotografos, public.eventos, public.fotos to anon, authenticated;
grant select on public.perfis, public.marcacoes, public.galeria_fotos, public.selecoes, public.pedidos, public.pedido_itens to authenticated;
grant select (id, evento_id, cliente, criado_em) on public.galerias to authenticated;      -- a senha embaralhada não sai do banco
grant update (comissao_pct) on public.configuracoes to authenticated;
grant update (nome, telefone) on public.perfis to authenticated;                            -- ninguém muda o próprio papel
grant update (marca, cidade, uf, bio, preco, preco_pacote) on public.fotografos to authenticated;
grant insert (fotografo_id, titulo, tipo, categoria, data, local, cidade, uf, preco, preco_pacote, oculto) on public.eventos to authenticated;
grant update (titulo, categoria, data, local, cidade, uf, preco, preco_pacote, oculto) on public.eventos to authenticated;
grant insert (evento_id, numero) on public.fotos to authenticated;
grant insert, delete on public.marcacoes to authenticated;
grant insert, delete on public.galeria_fotos to authenticated;
grant update (atendida) on public.selecoes to authenticated;
grant delete on public.eventos, public.fotos, public.galerias to authenticated;

create policy "todos veem a comissao" on public.configuracoes for select using (true);
create policy "admin muda a comissao" on public.configuracoes for update to authenticated using (public.eh_admin()) with check (public.eh_admin());

create policy "cada um ve o seu perfil" on public.perfis for select to authenticated using (id = auth.uid() or public.eh_admin());
create policy "cada um muda o seu perfil" on public.perfis for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy "publico ve fotografos ativos" on public.fotografos for select using (situacao = 'ativo' or id = auth.uid() or public.eh_admin());
create policy "fotografo muda a sua pagina" on public.fotografos for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy "publico ve eventos no ar" on public.eventos for select using (public.evento_no_ar(id) or fotografo_id = auth.uid() or public.eh_admin());
create policy "fotografo cria os seus eventos" on public.eventos for insert to authenticated
  with check (exists (select 1 from public.fotografos f where f.id = auth.uid() and f.id = fotografo_id and f.situacao <> 'bloqueado'));
create policy "fotografo muda os seus eventos" on public.eventos for update to authenticated using (fotografo_id = auth.uid()) with check (fotografo_id = auth.uid());
create policy "fotografo apaga os seus eventos" on public.eventos for delete to authenticated using (fotografo_id = auth.uid());

create policy "publico ve fotos a venda" on public.fotos for select using (
  (pronta and public.evento_no_ar(evento_id) and exists (select 1 from public.eventos e where e.id = evento_id and e.tipo = 'publico'))
  or public.evento_meu(evento_id) or public.comprei(id) or public.eh_admin());
create policy "fotografo envia fotos" on public.fotos for insert to authenticated with check (public.evento_meu(evento_id));
create policy "fotografo apaga fotos" on public.fotos for delete to authenticated using (public.evento_meu(evento_id));

create policy "fotografo cuida das marcacoes" on public.marcacoes for all to authenticated
  using (exists (select 1 from public.fotos f where f.id = foto_id and public.evento_meu(f.evento_id)))
  with check (exists (select 1 from public.fotos f where f.id = foto_id and public.evento_meu(f.evento_id)));

create policy "fotografo ve as suas galerias" on public.galerias for select to authenticated using (public.evento_meu(evento_id));
create policy "fotografo apaga as suas galerias" on public.galerias for delete to authenticated using (public.evento_meu(evento_id));
create policy "fotografo cuida das fotos da galeria" on public.galeria_fotos for all to authenticated
  using (exists (select 1 from public.galerias g where g.id = galeria_id and public.evento_meu(g.evento_id)))
  with check (exists (select 1 from public.galerias g join public.fotos f on f.evento_id = g.evento_id where g.id = galeria_id and f.id = foto_id and public.evento_meu(g.evento_id)));
create policy "fotografo ve as selecoes" on public.selecoes for select to authenticated using (exists (select 1 from public.galerias g where g.id = galeria_id and public.evento_meu(g.evento_id)));
create policy "fotografo marca atendida" on public.selecoes for update to authenticated using (exists (select 1 from public.galerias g where g.id = galeria_id and public.evento_meu(g.evento_id)));

create policy "ve os seus pedidos" on public.pedidos for select to authenticated
  using (comprador_id = auth.uid() or (fotografo_id = auth.uid() and situacao <> 'pendente') or public.eh_admin());
create policy "ve os itens dos seus pedidos" on public.pedido_itens for select to authenticated using (exists (select 1 from public.pedidos p where p.id = pedido_id));

-- Funções: fecha tudo e abre só o necessário para cada tipo de visitante.
revoke execute on function public.eh_admin(), public.evento_no_ar(uuid), public.evento_meu(uuid), public.comprei(uuid), public.ao_criar_conta(),
  public.virar_fotografo(text, text, text, text), public.admin_situacao_fotografo(uuid, text), public.admin_remover_evento(uuid, boolean), public.buscar_fotos(uuid, text),
  public.criar_pedido(uuid[]), public.confirmar_pagamento(bigint, text, int), public.criar_galeria(uuid, text, text, uuid[]), public.abrir_galeria(uuid, text),
  public.enviar_selecao(uuid, text, uuid[], text) from public, anon, authenticated;
grant execute on function public.eh_admin(), public.evento_no_ar(uuid), public.evento_meu(uuid), public.comprei(uuid), public.buscar_fotos(uuid, text),
  public.abrir_galeria(uuid, text), public.enviar_selecao(uuid, text, uuid[], text) to anon, authenticated, service_role;
grant execute on function public.virar_fotografo(text, text, text, text), public.admin_situacao_fotografo(uuid, text), public.admin_remover_evento(uuid, boolean),
  public.criar_pedido(uuid[]), public.criar_galeria(uuid, text, text, uuid[]) to authenticated;
grant execute on function public.confirmar_pagamento(bigint, text, int) to service_role;

-- ================= Arquivos =================
-- originais: privado. previas: público, só fotos à venda com marca d'água. galerias: privado, prévias de casamentos e festas.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('originais', 'originais', false, 31457280, array['image/jpeg']),
  ('previas', 'previas', true, 2097152, array['image/jpeg']),
  ('galerias', 'galerias', false, 2097152, array['image/jpeg']);

-- Caminho do original: <fotógrafo>/<evento>/<foto>.jpg. Não há regra de alteração: ninguém troca um arquivo já enviado.
create function public.foto_do_arquivo(p_nome text) returns uuid language sql immutable set search_path = '' as
$$ select case when p_nome ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$' then substr(p_nome, 75, 36)::uuid end $$;
create function public.original_e_meu(p_nome text) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.fotos f join public.eventos e on e.id = f.evento_id
   where f.id = public.foto_do_arquivo(p_nome) and e.fotografo_id = auth.uid() and p_nome = e.fotografo_id || '/' || e.id || '/' || f.id || '.jpg') $$;
revoke execute on function public.foto_do_arquivo(text), public.original_e_meu(text) from public, anon;
grant execute on function public.foto_do_arquivo(text), public.original_e_meu(text) to authenticated, service_role;

create policy "fotografo envia originais" on storage.objects for insert to authenticated with check (bucket_id = 'originais' and public.original_e_meu(name));
create policy "dono e comprador baixam originais" on storage.objects for select to authenticated
  using (bucket_id = 'originais' and (public.original_e_meu(name) or public.comprei(public.foto_do_arquivo(name))));

commit;
