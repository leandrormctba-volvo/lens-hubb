-- Confere as regras principais no Supabase real. Termina SEMPRE com um erro de propósito ("RESULTADO ..."),
-- para o banco desfazer tudo: nenhuma conta, foto ou pedido de teste fica gravado.
do $teste$
declare
  dono uuid := gen_random_uuid(); ana uuid := gen_random_uuid(); caio uuid := gen_random_uuid(); mari uuid := gen_random_uuid();
  ev uuid; festa uuid; lista uuid[]; fp uuid[]; gal uuid; ac uuid; ped bigint; n int; r jsonb; certos int := 0; erros text := '';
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
  for i in 1..5 loop lista := lista || (select id from public.nova_foto(ev)); end loop;
  for i in 1..3 loop fp := fp || (select id from public.nova_foto(festa)); end loop;
  perform public.marcar_foto(lista[1], array['1287']);
  insert into storage.objects (bucket_id, name) select 'galerias', festa || '/' || x || '.jpg' from unnest(fp) x;
  insert into storage.objects (bucket_id, name) values ('originais', ana || '/' || ev || '/' || lista[1] || '.jpg'), ('originais', ana || '/' || ev || '/' || lista[5] || '.jpg');
  begin insert into storage.objects (bucket_id, name) values ('previas', 'x.jpg'); erros := erros || ' [enviou direto para prévias]'; exception when insufficient_privilege then certos := certos + 1; end;
  gal := public.criar_galeria(festa, 'Cliente', 'flor2026', array[1, 2]);

  reset role; set local role anon; perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  select count(*) into n from public.eventos where id = ev;
  if n = 0 then certos := certos + 1; else erros := erros || ' [evento sem aprovação apareceu]'; end if;

  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', dono, 'role', 'authenticated')::text, true); set local role authenticated;
  perform public.admin_situacao_fotografo(ana, 'ativo');
  reset role;
  update public.fotografos set recebe_pagamento = true where id = ana; update public.fotos set pronta = true where id = any (lista || fp);

  set local role anon; perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  select count(*) into n from public.eventos where id = ev; if n = 1 then certos := certos + 1; else erros := erros || ' [aprovado não apareceu]'; end if;
  select count(*) into n from public.buscar_fotos(ev, '1287'); if n = 1 then certos := certos + 1; else erros := erros || ' [busca por número]'; end if;
  begin perform 1 from public.marcacoes; erros := erros || ' [público leu nomes]'; exception when insufficient_privilege then certos := certos + 1; end;
  begin perform public.criar_pedido(lista); erros := erros || ' [visitante comprou]'; exception when insufficient_privilege then certos := certos + 1; end;
  r := public.abrir_galeria(gal, 'errada'); if not (r ->> 'ok')::boolean then certos := certos + 1; else erros := erros || ' [senha errada abriu]'; end if;
  select count(*) into n from public.eventos where id = festa; if n = 0 then certos := certos + 1; else erros := erros || ' [evento privado apareceu]'; end if;
  select count(*) into n from storage.objects where bucket_id = 'galerias'; if n = 0 then certos := certos + 1; else erros := erros || ' [viu galeria sem senha]'; end if;
  ac := (public.abrir_galeria(gal, 'flor2026') ->> 'acesso')::uuid;
  if jsonb_array_length(public.ver_galeria(ac) -> 'fotos') = 2 then certos := certos + 1; else erros := erros || ' [senha certa não abriu]'; end if;
  perform set_config('request.headers', json_build_object('x-galeria', ac)::text, true);
  select count(*) into n from storage.objects where bucket_id = 'galerias'; if n = 2 then certos := certos + 1; else erros := erros || ' [com senha viu ' || n || ']'; end if;
  perform set_config('request.headers', '{}', true);
  perform public.enviar_selecao(ac, fp, 'oi');
  begin perform public.enviar_selecao(gen_random_uuid(), fp, 'oi'); erros := erros || ' [seleção sem acesso]'; exception when raise_exception then certos := certos + 1; end;

  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', mari, 'role', 'authenticated')::text, true); set local role authenticated;
  ped := public.criar_pedido(lista[1:4]);
  if public.meu_pedido(ped) is null then certos := certos + 1; else erros := erros || ' [viu compra não paga]'; end if;
  select total into n from public.pedidos where id = ped; if n = 5990 then certos := certos + 1; else erros := erros || ' [preço do pacote]'; end if;
  begin update public.pedidos set situacao = 'pago' where id = ped; erros := erros || ' [cliente marcou pago]'; exception when insufficient_privilege then certos := certos + 1; end;
  begin perform public.confirmar_pagamento(ped, 'x', 5990); erros := erros || ' [cliente confirmou pagamento]'; exception when insufficient_privilege then certos := certos + 1; end;
  select count(*) into n from storage.objects where bucket_id = 'originais'; if n = 0 then certos := certos + 1; else erros := erros || ' [baixou sem pagar]'; end if;
  reset role; set local role service_role; perform public.confirmar_pagamento(ped, 'teste-mp', 5990); reset role;
  set local role authenticated;
  select count(*) into n from storage.objects where bucket_id = 'originais'; if n = 1 then certos := certos + 1; else erros := erros || ' [depois de pagar, baixou ' || n || ']'; end if;
  if jsonb_array_length(public.meu_pedido(ped) -> 'fotos') = 4 then certos := certos + 1; else erros := erros || ' [compra paga não mostrou fotos]'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', ana, 'role', 'authenticated')::text, true);
  if public.galerias_do_evento(festa) -> 0 -> 'selecoes' -> 0 -> 'numeros' = '[1, 2]' then certos := certos + 1; else erros := erros || ' [seleção errada no painel]'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', caio, 'role', 'authenticated')::text, true);
  select count(*) into n from public.pedidos; if n = 0 then certos := certos + 1; else erros := erros || ' [outro viu a venda]'; end if;
  reset role;
  select count(*) into n from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity;
  if n = 0 then certos := certos + 1; else erros := erros || ' [tabela sem proteção]'; end if;

  raise exception 'RESULTADO: % de 26 certos.% (tudo foi desfeito)', certos, case when erros = '' then ' Nenhuma falha.' else ' FALHAS:' || erros end;
end $teste$;
