-- Confere as regras principais no Supabase real. Termina SEMPRE com um erro de propósito ("RESULTADO ..."),
-- para o banco desfazer tudo: nenhuma conta, foto ou pedido de teste fica gravado.
do $teste$
declare
  dono uuid := gen_random_uuid(); ana uuid := gen_random_uuid(); caio uuid := gen_random_uuid(); mari uuid := gen_random_uuid();
  ev uuid; festa uuid; fotos uuid[]; fp uuid[]; gal uuid; ped bigint; n int; r jsonb; certos int := 0; erros text := '';
begin
  insert into auth.users (id, email, raw_user_meta_data) values
    (dono, 'teste-dono@exemplo.invalid', '{"nome":"Dono"}'), (ana, 'teste-ana@exemplo.invalid', '{"nome":"Ana","papel":"admin"}'),
    (caio, 'teste-caio@exemplo.invalid', '{"nome":"Caio"}'), (mari, 'teste-mari@exemplo.invalid', '{"nome":"Mari"}');
  select count(*) into n from public.perfis where id in (dono, ana, caio, mari) and papel = 'cliente';
  if n = 4 then certos := certos + 1; else erros := erros || ' [conta nova não nasce cliente]'; end if;
  update public.perfis set papel = 'admin' where id = dono;

  perform set_config('request.jwt.claims', json_build_object('sub', ana, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.virar_fotografo('Teste Ana', 'teste-ana-x1', 'Curitiba', 'PR');
  begin update public.fotografos set situacao = 'ativo' where id = ana; erros := erros || ' [fotógrafo se aprovou]'; exception when insufficient_privilege then certos := certos + 1; end;
  begin update public.perfis set papel = 'admin' where id = ana; erros := erros || ' [virou admin]'; exception when insufficient_privilege then certos := certos + 1; end;
  begin perform 1 from public.contas_pagamento; erros := erros || ' [leu credenciais]'; exception when insufficient_privilege then certos := certos + 1; end;
  insert into public.eventos (fotografo_id, titulo, tipo, categoria, data, cidade, uf, preco, preco_pacote) values (ana, 'Corrida Teste', 'publico', 'Corrida', current_date, 'Curitiba', 'PR', 1990, 5990) returning id into ev;
  insert into public.eventos (fotografo_id, titulo, tipo, categoria, data, cidade, uf, preco, preco_pacote) values (ana, 'Festa Teste', 'privado', 'Festa', current_date, 'Curitiba', 'PR', 1990, 5990) returning id into festa;
  with x as (insert into public.fotos (evento_id, numero) select ev, i from generate_series(1, 5) i returning id) select array_agg(id) into fotos from x;
  with x as (insert into public.fotos (evento_id, numero) select festa, i from generate_series(1, 3) i returning id) select array_agg(id) into fp from x;
  insert into public.marcacoes values (fotos[1], '1287');
  insert into storage.objects (bucket_id, name) values ('originais', ana || '/' || ev || '/' || fotos[1] || '.jpg'), ('originais', ana || '/' || ev || '/' || fotos[5] || '.jpg');
  begin insert into storage.objects (bucket_id, name) values ('previas', 'x.jpg'); erros := erros || ' [enviou direto para prévias]'; exception when insufficient_privilege then certos := certos + 1; end;
  gal := public.criar_galeria(festa, 'Cliente', 'flor2026', fp);

  reset role; set local role anon; perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  select count(*) into n from public.eventos where id = ev;
  if n = 0 then certos := certos + 1; else erros := erros || ' [evento sem aprovação apareceu]'; end if;

  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', dono, 'role', 'authenticated')::text, true); set local role authenticated;
  perform public.admin_situacao_fotografo(ana, 'ativo');
  reset role;
  update public.fotografos set recebe_pagamento = true where id = ana; update public.fotos set pronta = true where id = any (fotos || fp);

  set local role anon; perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  select count(*) into n from public.eventos where id = ev; if n = 1 then certos := certos + 1; else erros := erros || ' [aprovado não apareceu]'; end if;
  select count(*) into n from public.buscar_fotos(ev, '1287'); if n = 1 then certos := certos + 1; else erros := erros || ' [busca por número]'; end if;
  begin perform 1 from public.marcacoes; erros := erros || ' [público leu nomes]'; exception when insufficient_privilege then certos := certos + 1; end;
  begin perform public.criar_pedido(fotos); erros := erros || ' [visitante comprou]'; exception when insufficient_privilege then certos := certos + 1; end;
  r := public.abrir_galeria(gal, 'errada'); if not (r ->> 'ok')::boolean then certos := certos + 1; else erros := erros || ' [senha errada abriu]'; end if;
  r := public.abrir_galeria(gal, 'flor2026'); if (r ->> 'ok')::boolean and jsonb_array_length(r -> 'fotos') = 3 then certos := certos + 1; else erros := erros || ' [senha certa não abriu]'; end if;

  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', mari, 'role', 'authenticated')::text, true); set local role authenticated;
  ped := public.criar_pedido(fotos[1:4]);
  select total into n from public.pedidos where id = ped; if n = 5990 then certos := certos + 1; else erros := erros || ' [preço do pacote]'; end if;
  begin update public.pedidos set situacao = 'pago' where id = ped; erros := erros || ' [cliente marcou pago]'; exception when insufficient_privilege then certos := certos + 1; end;
  begin perform public.confirmar_pagamento(ped, 'x', 5990); erros := erros || ' [cliente confirmou pagamento]'; exception when insufficient_privilege then certos := certos + 1; end;
  select count(*) into n from storage.objects where bucket_id = 'originais'; if n = 0 then certos := certos + 1; else erros := erros || ' [baixou sem pagar]'; end if;
  reset role; set local role service_role; perform public.confirmar_pagamento(ped, 'teste-mp', 5990); reset role;
  set local role authenticated;
  select count(*) into n from storage.objects where bucket_id = 'originais'; if n = 1 then certos := certos + 1; else erros := erros || ' [depois de pagar, baixou ' || n || ']'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', caio, 'role', 'authenticated')::text, true);
  select count(*) into n from public.pedidos; if n = 0 then certos := certos + 1; else erros := erros || ' [outro viu a venda]'; end if;
  reset role;
  select count(*) into n from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity;
  if n = 0 then certos := certos + 1; else erros := erros || ' [tabela sem proteção]'; end if;

  raise exception 'RESULTADO: % de 19 certos.% (tudo foi desfeito)', certos, case when erros = '' then ' Nenhuma falha.' else ' FALHAS:' || erros end;
end $teste$;
