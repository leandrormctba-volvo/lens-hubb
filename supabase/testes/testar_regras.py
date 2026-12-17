"""Testa o banco da Lens Hubb num PostgreSQL temporário, inclusive com tentativas de fraude.
Uso: pip install pgserver "psycopg[binary]" e depois: python testar_regras.py <pasta-temporaria>"""
import json
import sys
import uuid
from pathlib import Path

import pgserver
import psycopg

# Imita o que o Supabase já traz pronto (contas, arquivos e tipos de visitante).
IMITACAO = """
do $$ begin create role anon; create role authenticated; create role service_role bypassrls; exception when duplicate_object then null; end $$;
create schema auth; create schema storage; create schema extensions;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, unique (bucket_id, name));
alter table storage.objects enable row level security;
grant usage on schema auth, storage, public, extensions to anon, authenticated, service_role;
grant all on storage.objects to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
"""
CRIPTO_FALSA = """
create function extensions.gen_salt(text, int) returns text language sql as $$ select 'sal' $$;
create function extensions.crypt(text, text) returns text language sql as $$ select md5('sal' || $1) $$;
"""

uri = pgserver.get_server(sys.argv[1]).get_uri()
with psycopg.connect(uri, autocommit=True) as adm:
    adm.execute("drop database if exists lens")
    adm.execute("create database lens")
con = psycopg.connect(uri.rsplit("/", 1)[0] + "/lens", autocommit=True)
con.execute(IMITACAO)
sql = "\n".join(m.read_text(encoding="utf-8") for m in sorted((Path(__file__).parent.parent / "migrations").glob("*.sql")))
if not con.execute("select 1 from pg_available_extensions where name = 'pgcrypto'").fetchone():
    print("aviso: pgcrypto não existe neste banco de teste; o embaralhamento da senha foi imitado")
    con.execute(CRIPTO_FALSA)
    sql = sql.replace("create extension if not exists pgcrypto with schema extensions;", "")
con.execute(sql)

ok = falhas = 0


def como(uid, papel, q, *p):
    with con.transaction():
        con.execute("select set_config('request.uid', %s, true)", (str(uid or ""),))
        con.execute(f"set local role {papel}")
        cur = con.execute(q, p)
        return cur.fetchall() if cur.description else cur.rowcount


def confere(nome, valor, esperado):
    global ok, falhas
    if valor == esperado:
        ok += 1
    else:
        falhas += 1
        print(f"FALHOU: {nome}: veio {valor!r}, esperado {esperado!r}")


def barra(nome, uid, papel, q, *p, zero=False):
    """A ação precisa ser recusada (erro) ou não mudar nada (zero linhas)."""
    global ok, falhas
    try:
        r = como(uid, papel, q, *p)
        passou = zero and r in (0, [])
    except psycopg.Error as e:
        # Erro de digitação no teste não conta como bloqueio.
        passou = not isinstance(e, (psycopg.errors.SyntaxError, psycopg.errors.UndefinedColumn, psycopg.errors.UndefinedTable, psycopg.errors.UndefinedFunction))
        r = str(e).splitlines()[0]
    if passou:
        ok += 1
        if "-v" in sys.argv:
            print(f"  barrado: {nome} -> {r}")
    else:
        falhas += 1
        print(f"FALHOU (deveria barrar): {nome}: {r!r}")


A, S = "authenticated", "service_role"


def conta(nome, extra=""):
    return con.execute("insert into auth.users (email, raw_user_meta_data) values (%s, jsonb_build_object('nome', %s::text, 'papel', 'admin')) returning id", (nome + "@exemplo.com", nome)).fetchone()[0]


dono, ana, caio, mari, joao = (conta(n) for n in ("dono", "ana", "caio", "mariana", "joao"))
confere("conta nova nasce cliente", con.execute("select distinct papel from public.perfis").fetchall(), [("cliente",)])
con.execute("update public.perfis set papel = 'admin' where id = %s", (dono,))

# --- fotógrafos ---
for u, m, e in ((ana, "Ana Prado", "ana-prado"), (caio, "Luz Norte", "luz-norte")):
    como(u, A, "select public.virar_fotografo(%s, %s, 'Curitiba', 'pr')", m, e)
barra("virar fotógrafo duas vezes", ana, A, "select public.virar_fotografo('Outra', 'outra', 'Curitiba', 'PR')")
barra("endereço repetido", joao, A, "select public.virar_fotografo('Ana Falsa', 'ana-prado', 'Curitiba', 'PR')")
barra("cliente se promove a admin", mari, A, "update public.perfis set papel = 'admin' where id = %s", mari)
barra("fotógrafo se aprova", ana, A, "update public.fotografos set situacao = 'ativo' where id = %s", ana)
barra("fotógrafo chama a função de aprovar", ana, A, "select public.admin_situacao_fotografo(%s, 'ativo')", ana)
barra("visitante chama a função de aprovar", None, "anon", "select public.admin_situacao_fotografo(%s, 'ativo')", ana)
confere("público não vê fotógrafo em análise", como(None, "anon", "select id from public.fotografos"), [])


def evento(u, titulo, tipo="publico", preco=1990, pacote=5990):
    return como(u, A, "insert into public.eventos (fotografo_id, titulo, tipo, categoria, data, cidade, uf, preco, preco_pacote) values (%s,%s,%s,'Corrida','2026-12-13','Curitiba','PR',%s,%s) returning id", u, titulo, tipo, preco, pacote)[0][0]


def fotos(u, ev, n, pronta=True):
    ids = [como(u, A, "select id from public.nova_foto(%s)", ev)[0][0] for _ in range(n)]
    if pronta:
        como(None, S, "update public.fotos set pronta = true where evento_id = %s", ev)
    return ids


corrida = evento(ana, "Corrida Teste")
fa = fotos(ana, corrida, 8)
barra("criar evento em nome de outro", ana, A, "insert into public.eventos (fotografo_id, titulo, tipo, categoria, data, cidade, uf, preco, preco_pacote) values (%s,'Golpe','publico','Show','2026-12-13','Curitiba','PR',1000,1000)", caio)
barra("cliente cria evento", mari, A, "insert into public.eventos (fotografo_id, titulo, tipo, categoria, data, cidade, uf, preco, preco_pacote) values (%s,'Golpe','publico','Show','2026-12-13','Curitiba','PR',1000,1000)", mari)
confere("evento de fotógrafo em análise fica fora do ar", como(None, "anon", "select id from public.eventos"), [])
for u in (ana, caio):
    como(dono, A, "select public.admin_situacao_fotografo(%s, 'ativo')", u)
confere("aprovado aparece", len(como(None, "anon", "select id from public.eventos")), 1)
show = evento(caio, "Show Teste", preco=1000, pacote=2500)
fc = fotos(caio, show, 5)
festa = evento(caio, "Casamento Teste", "privado")
fp = fotos(caio, festa, 4)

barra("mudar preço do evento de outro", caio, A, "update public.eventos set preco = 100 where id = %s", corrida, zero=True)
barra("apagar evento de outro", caio, A, "delete from public.eventos where id = %s", corrida, zero=True)
barra("enviar foto no evento de outro", caio, A, "select * from public.nova_foto(%s)", corrida)
barra("criar foto sem passar pelo servidor", ana, A, "insert into public.fotos (evento_id, numero) values (%s, 99)", corrida)
barra("fotógrafo marca foto como pronta", ana, A, "update public.fotos set pronta = true")
barra("fotógrafo desfaz remoção da administração", ana, A, "update public.eventos set removido = false where id = %s", corrida)
confere("fotos de galeria privada não aparecem", como(mari, A, "select id from public.fotos where evento_id = %s", festa), [])

# --- busca ---
for f, t in ((fa[0], "1287"), (fa[1], "1287"), (fa[1], "Mariana Costa"), (fa[2], "12")):
    como(ana, A, "insert into public.marcacoes values (%s, %s)", f, t)
barra("marcar foto de outro", caio, A, "insert into public.marcacoes values (%s, 'x')", fa[0])
confere("busca por número", len(como(None, "anon", "select * from public.buscar_fotos(%s, '1287')", corrida)), 2)
confere("busca por nome", len(como(None, "anon", "select * from public.buscar_fotos(%s, 'mariana')", corrida)), 1)
confere("busca com % não lista todos", como(None, "anon", "select * from public.buscar_fotos(%s, '%%%%%%')", corrida), [])
barra("público lê a lista de nomes", None, "anon", "select * from public.marcacoes")
barra("cliente lê a lista de nomes", mari, A, "select * from public.marcacoes", zero=True)

# --- compra ---
PED = "select public.criar_pedido(%s)"
barra("comprar sem o fotógrafo receber pagamento", mari, A, PED, [fa[0]])
como(None, S, "update public.fotografos set recebe_pagamento = true")
barra("comprar sem entrar", None, "anon", PED, [fa[0]])
barra("comprar de dois fotógrafos num pagamento só", mari, A, PED, [fa[0], fc[0]])
barra("comprar foto de galeria privada", mari, A, PED, [fp[0]])
barra("comprar nada", mari, A, PED, [])
um = como(mari, A, PED, [fa[0], fa[0]])[0][0]
tot = lambda p: con.execute("select total, comissao, (select sum(valor) from public.pedido_itens where pedido_id = p.id)::int from public.pedidos p where id = %s", (p,)).fetchone()
confere("uma foto, sem cobrar repetida", tot(um), (1990, 199, 1990))
pac = como(mari, A, PED, fa[1:8])[0][0]
confere("pacote: total, comissão e soma dos itens", tot(pac), (5990, 599, 5990))
confere("três fotos avulsas", tot(como(joao, A, PED, fc[:3])[0][0]), (3000, 300, 3000))
barra("cliente marca como pago", mari, A, "update public.pedidos set situacao = 'pago' where id = %s", um)
barra("cliente chama a confirmação de pagamento", mari, A, "select public.confirmar_pagamento(%s, 'x', 1990)", um)
barra("cliente cria pedido com preço próprio", mari, A, "insert into public.pedidos (comprador_id, comprador_nome, comprador_email, fotografo_id, total, comissao_pct, comissao) values (%s,'a','b',%s,1,0,0)", mari, ana)
barra("pagamento com valor menor", None, S, "select public.confirmar_pagamento(%s, 'mp1', 100)", um)

# --- arquivos originais ---
arq = lambda u, e, f: f"{u}/{e}/{f}.jpg"
ENV = "insert into storage.objects (bucket_id, name) values ('originais', %s)"
LER = "select name from storage.objects where bucket_id = 'originais'"
for f in fa:
    como(ana, A, ENV, arq(ana, corrida, f))
barra("enviar arquivo na pasta de outro", caio, A, ENV, arq(ana, corrida, uuid.uuid4()))
barra("enviar arquivo sem foto", ana, A, ENV, arq(ana, corrida, uuid.uuid4()))
barra("enviar com nome inválido", ana, A, ENV, "../x.jpg")
barra("enviar direto para as prévias", ana, A, "insert into storage.objects (bucket_id, name) values ('previas', 'x.jpg')")
barra("trocar original já enviado", ana, A, "update storage.objects set name = 'y'", zero=True)
confere("antes de pagar, não baixa", como(mari, A, LER), [])
confere("confirma pagamento", como(None, S, "select public.confirmar_pagamento(%s, 'mp1', 1990)", um), [(True,)])
confere("aviso repetido não dá problema", como(None, S, "select public.confirmar_pagamento(%s, 'mp1', 1990)", um), [(True,)])
barra("mesmo pagamento em dois pedidos", None, S, "select public.confirmar_pagamento(%s, 'mp1', 5990)", pac)
confere("depois de pagar, baixa só a comprada", como(mari, A, LER), [(arq(ana, corrida, fa[0]),)])
confere("outro cliente não baixa", como(joao, A, LER), [])
confere("outro fotógrafo não baixa", como(caio, A, LER), [])
confere("visitante não baixa", como(None, "anon", LER), [])
barra("comprar de novo a mesma foto", mari, A, PED, [fa[0]])
barra("apagar foto vendida", ana, A, "delete from public.fotos where id = %s", fa[0])
barra("apagar evento com venda", ana, A, "delete from public.eventos where id = %s", corrida)

# --- quem vê as vendas ---
PEDS = "select id from public.pedidos order by id"
confere("fotógrafa vê só a venda paga dela", como(ana, A, PEDS), [(um,)])
confere("outro fotógrafo não vê", como(caio, A, PEDS), [])
confere("cliente vê os pedidos dela", len(como(mari, A, PEDS)), 2)
confere("admin vê todos", len(como(dono, A, PEDS)), 3)
confere("itens seguem a mesma regra", (len(como(ana, A, "select * from public.pedido_itens")), len(como(caio, A, "select * from public.pedido_itens"))), (1, 0))
barra("visitante lê pedidos", None, "anon", PEDS)
confere("cliente só vê o próprio perfil", como(mari, A, "select id from public.perfis"), [(mari,)])
barra("ler credenciais do Mercado Pago", ana, A, "select * from public.contas_pagamento")
barra("admin do site lê credenciais", dono, A, "select * from public.contas_pagamento")
barra("fotógrafo muda a comissão", ana, A, "update public.configuracoes set comissao_pct = 0", zero=True)
confere("admin muda a comissão", como(dono, A, "update public.configuracoes set comissao_pct = 15"), 1)
confere("venda antiga mantém a comissão", tot(um)[1], 199)

# --- envio de fotos (0002) ---
PREV = "insert into storage.objects (bucket_id, name) values ('previas', %s)"
nf, num = como(ana, A, "select * from public.nova_foto(%s)", corrida)[0]
confere("numeração continua", num, 9)
barra("publicar foto sem os arquivos", ana, A, "select public.foto_pronta(%s)", nf)
barra("prévia no evento de outro", caio, A, PREV, f"{corrida}/{nf}.jpg")
barra("prévia de galeria privada em área pública", caio, A, PREV, f"{festa}/{fp[0]}.jpg")
como(ana, A, ENV, arq(ana, corrida, nf))
como(ana, A, PREV, f"{corrida}/{nf}.jpg")
barra("outro publica a minha foto", caio, A, "select public.foto_pronta(%s)", nf)
como(ana, A, "select public.foto_pronta(%s)", nf)
confere("vira capa do evento", como(None, "anon", "select capa from public.eventos where id = %s", corrida), [(nf,)])
como(ana, A, "select public.marcar_foto(%s, array['55', ' 55 ', '', 'Zé'])", nf)
confere("marcação sem repetir", sorted(x[0] for x in como(ana, A, "select termo from public.marcacoes where foto_id = %s", nf)), ["55", "Zé"])
barra("marcar a foto de outro pela função", caio, A, "select public.marcar_foto(%s, array['1'])", nf)
APAGA = "delete from storage.objects where name = %s"
barra("apagar arquivo de outro", caio, A, APAGA, arq(ana, corrida, nf), zero=True)
barra("apagar original vendido", ana, A, APAGA, arq(ana, corrida, fa[0]), zero=True)
confere("apagar o que não vendeu", (como(ana, A, APAGA, arq(ana, corrida, nf)), como(ana, A, APAGA, f"{corrida}/{nf}.jpg"), como(ana, A, "delete from public.fotos where id = %s", nf)), (1, 1, 1))
confere("outra foto assume a capa", como(None, "anon", "select capa from public.eventos where id = %s", corrida), [(fa[0],)])
vazio = evento(caio, "Evento para apagar")
fotos(caio, vazio, 2)
confere("apagar evento sem venda", como(caio, A, "delete from public.eventos where id = %s", vazio), 1)
VENDA = "select public.evento_tem_venda(%s)"
confere("venda paga e pagamento em andamento prendem o evento", (como(ana, A, VENDA, corrida)[0][0], como(caio, A, VENDA, show)[0][0]), (True, True))
barra("apagar foto com pagamento em andamento", caio, A, "delete from public.fotos where id = %s", fc[0])
con.execute("update public.pedidos set criado_em = now() - interval '3 hours' where situacao = 'pendente'")
confere("pedido abandonado não prende", (como(caio, A, VENDA, show)[0][0], como(caio, A, "delete from public.fotos where id = %s", fc[0])), (False, 1))
barra("fotógrafo lê contatos dos outros", ana, A, "select * from public.admin_fotografos()")
confere("admin vê contatos e vendas", [(r[0], r[12]) for r in como(dono, A, "select * from public.admin_fotografos()") if r[0] == ana], [(ana, 1990)])

# --- galerias privadas (0003) ---
confere("evento privado não aparece para o público", (como(None, "anon", "select id from public.eventos where id = %s", festa), como(mari, A, "select id from public.eventos where id = %s", festa)), ([], []))
confere("dono e admin veem o evento privado", (len(como(caio, A, "select id from public.eventos where id = %s", festa)), len(como(dono, A, "select id from public.eventos where id = %s", festa))), (1, 1))
CRIA = "select public.criar_galeria(%s, %s, %s, %s)"
g = como(caio, A, CRIA, festa, "Helena", "flor2026", [1, 2, 3, 99])[0][0]
barra("criar galeria no evento de outro", ana, A, CRIA, festa, "Xis", "flor2026", None)
barra("galeria em evento público", caio, A, CRIA, show, "Xis", "flor2026", None)
barra("senha curta", caio, A, CRIA, festa, "Xis", "abc", None)
barra("números que não existem", caio, A, CRIA, festa, "Xis", "flor2026", [77])
barra("visitante cria galeria", None, "anon", CRIA, festa, "Xis", "flor2026", None)
ABRE, VER, SEL = "select public.abrir_galeria(%s, %s)", "select public.ver_galeria(%s)", "select public.enviar_selecao(%s, %s, %s)"
confere("senha errada não dá acesso", como(None, "anon", ABRE, g, "errada")[0][0], {"ok": False, "motivo": "senha"})
t = como(None, "anon", ABRE, g, "flor2026")[0][0]["acesso"]
r = como(None, "anon", VER, t)[0][0]
confere("acesso mostra só as fotos escolhidas", (r["cliente"], r["titulo"], [f["id"] for f in r["fotos"]]), ("Helena", "Casamento Teste", [str(x) for x in fp[:3]]))
confere("acesso inventado não abre", como(None, "anon", VER, uuid.uuid4()), [(None,)])
barra("ler a senha embaralhada", caio, A, "select senha_hash from public.galerias")
barra("ler os acessos", caio, A, "select * from public.galeria_acessos")
barra("visitante lista as galerias", None, "anon", "select id from public.galerias")

GAL = "insert into storage.objects (bucket_id, name) values ('galerias', %s)"
for f in fp:
    como(caio, A, GAL, f"{festa}/{f}.jpg")
barra("prévia privada no evento de outro", ana, A, GAL, f"{festa}/{uuid.uuid4()}.jpg")
barra("prévia pública na área privada", caio, A, GAL, f"{show}/{fc[1]}.jpg")


def ve(uid, acesso):
    """O que dá para abrir na área das galerias, com o cabeçalho que o site manda."""
    with con.transaction():
        con.execute("select set_config('request.uid', %s, true), set_config('request.headers', %s, true)", (str(uid or ""), json.dumps({"x-galeria": str(acesso)} if acesso else {})))
        con.execute("set local role " + (A if uid else "anon"))
        return len(con.execute("select name from storage.objects where bucket_id = 'galerias'").fetchall())


confere("sem senha não vê foto nenhuma", (ve(None, None), ve(mari, None), ve(ana, None), ve(None, uuid.uuid4()), ve(None, "' or 1=1 --")), (0, 0, 0, 0, 0))
confere("com a senha vê só as da galeria", (ve(None, t), ve(mari, t)), (3, 3))
confere("fotógrafo vê as dele", ve(caio, None), 4)
como(None, "anon", SEL, t, [fp[0], fp[0], fp[3], fa[0]], " oi ")
confere("seleção só aceita fotos da galeria", con.execute("select fotos, recado from public.selecoes").fetchone(), ([fp[0]], "oi"))
barra("seleção vazia", None, "anon", SEL, t, [fp[3]], "")
barra("seleção sem acesso", None, "anon", SEL, uuid.uuid4(), [fp[0]], "")
confere("fotógrafo vê a seleção, outro não", (len(como(caio, A, "select * from public.selecoes")), len(como(ana, A, "select * from public.selecoes"))), (1, 0))
confere("cliente comum não marca como atendida", como(mari, A, "update public.selecoes set atendida = true"), 0)
gs = como(caio, A, "select public.galerias_do_evento(%s)", festa)[0][0]
confere("painel mostra fotos e números escolhidos", (gs[0]["fotos"], gs[0]["selecoes"][0]["numeros"]), (3, [1]))
barra("painel de outro fotógrafo", ana, A, "select public.galerias_do_evento(%s)", festa)
toda = como(caio, A, CRIA, festa, "Turma", "turma2026", None)[0][0]
fotos(caio, festa, 1)
t2 = como(None, "anon", ABRE, toda, "turma2026")[0][0]["acesso"]
confere("galeria inteira inclui foto enviada depois", len(como(None, "anon", VER, t2)[0][0]["fotos"]), 5)
confere("um acesso não abre a outra galeria", len(como(None, "anon", VER, t)[0][0]["fotos"]), 3)
con.execute("update public.galeria_acessos set vence_em = now() where id = %s", (t2,))
confere("acesso vencido não vale", (como(None, "anon", VER, t2), ve(None, t2)), ([(None,)], 0))
barra("trocar a senha da galeria de outro", ana, A, "select public.trocar_senha_galeria(%s, 'nova2026')", g)
for _ in range(10):
    como(None, "anon", ABRE, g, "errada")
confere("trava depois de 10 erros", como(None, "anon", ABRE, g, "flor2026")[0][0].get("motivo"), "espere")
como(caio, A, "select public.trocar_senha_galeria(%s, 'nova2026')", g)
confere("senha nova fecha os acessos antigos", (ve(None, t), como(None, "anon", VER, t)), (0, [(None,)]))
confere("senha nova destrava, a velha não serve", (como(None, "anon", ABRE, g, "flor2026")[0][0]["ok"], como(None, "anon", ABRE, g, "nova2026")[0][0]["ok"]), (False, True))
t = como(None, "anon", ABRE, g, "nova2026")[0][0]["acesso"]
como(caio, A, "update public.eventos set oculto = true where id = %s", festa)
confere("evento oculto fecha a galeria", (ve(None, t), como(None, "anon", ABRE, g, "nova2026")[0][0]["ok"]), (0, False))
como(caio, A, "update public.eventos set oculto = false where id = %s", festa)
nova = como(caio, A, "select id from public.nova_foto(%s)", festa)[0][0]
como(caio, A, ENV, arq(caio, festa, nova))
barra("foto privada sem a prévia", caio, A, "select public.foto_pronta(%s)", nova)
como(caio, A, GAL, f"{festa}/{nova}.jpg")
como(caio, A, "select public.foto_pronta(%s)", nova)
confere("foto privada fica pronta", con.execute("select pronta from public.fotos where id = %s", (nova,)).fetchone(), (True,))

# --- download da compra (0003) ---
MEU = "select public.meu_pedido(%s)"
r = como(mari, A, MEU, um)[0][0]
confere("compra paga mostra o caminho do original", [f["arquivo"] for f in r["fotos"]], [arq(ana, corrida, fa[0])])
confere("compra não paga não mostra", como(mari, A, MEU, pac), [(None,)])
confere("compra de outra pessoa não mostra", (como(joao, A, MEU, um), como(ana, A, MEU, um)), ([(None,)], [(None,)]))
barra("visitante vê compra", None, "anon", MEU, um)

# --- bloqueio ---
como(dono, A, "select public.admin_situacao_fotografo(%s, 'bloqueado')", ana)
confere("bloqueado sai do ar", como(None, "anon", "select id from public.eventos where id = %s", corrida), [])
confere("compra continua aberta com o evento fora do ar", len(como(mari, A, MEU, um)[0][0]["fotos"]), 1)
confere("quem comprou continua baixando", len(como(mari, A, LER)), 1)
barra("bloqueado cria evento", ana, A, "insert into public.eventos (fotografo_id, titulo, tipo, categoria, data, cidade, uf, preco, preco_pacote) values (%s,'Novo','publico','Show','2026-12-13','Curitiba','PR',1000,1000)", ana)

con.execute("update public.pedidos set situacao = 'devolvido' where id = %s", (um,))
confere("compra devolvida não baixa mais", (como(mari, A, LER), como(mari, A, MEU, um)), ([], [(None,)]))
sem = con.execute("select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity").fetchall()
confere("todas as tabelas têm proteção ligada", sem, [])
print(f"{ok} testes passaram, {falhas} falharam")
sys.exit(1 if falhas else 0)
