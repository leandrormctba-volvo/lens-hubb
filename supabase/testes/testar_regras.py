"""Testa o banco da Lens Hubb num PostgreSQL temporário, inclusive com tentativas de fraude.
Uso: pip install pgserver "psycopg[binary]" e depois: python testar_regras.py <pasta-temporaria>"""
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

# --- galerias privadas ---
g = como(caio, A, "select public.criar_galeria(%s, 'Helena', 'flor2026', %s)", festa, fp[:3] + [fa[0]])[0][0]
barra("criar galeria no evento de outro", ana, A, "select public.criar_galeria(%s, 'X y', 'flor2026', %s)", festa, fp)
ABRE = "select public.abrir_galeria(%s, %s)"
r = como(None, "anon", ABRE, g, "flor2026")[0][0]
confere("senha certa abre, sem foto de outro evento", (r["ok"], len(r["fotos"])), (True, 3))
barra("ler a senha embaralhada", caio, A, "select senha_hash from public.galerias")
r = como(None, "anon", "select public.enviar_selecao(%s, 'flor2026', %s, 'oi')", g, [fp[0], fp[3], fa[0]])[0][0]
confere("seleção só aceita fotos da galeria", (r["ok"], con.execute("select fotos from public.selecoes").fetchone()[0]), (True, [fp[0]]))
confere("fotógrafo vê a seleção, outro não", (len(como(caio, A, "select * from public.selecoes")), len(como(ana, A, "select * from public.selecoes"))), (1, 0))
for _ in range(10):
    como(None, "anon", ABRE, g, "errada")
confere("trava depois de 10 erros", como(None, "anon", ABRE, g, "flor2026")[0][0].get("motivo"), "espere")

# --- bloqueio ---
como(dono, A, "select public.admin_situacao_fotografo(%s, 'bloqueado')", ana)
confere("bloqueado sai do ar", como(None, "anon", "select id from public.eventos where id = %s", corrida), [])
confere("quem comprou continua baixando", len(como(mari, A, LER)), 1)
barra("bloqueado cria evento", ana, A, "insert into public.eventos (fotografo_id, titulo, tipo, categoria, data, cidade, uf, preco, preco_pacote) values (%s,'Novo','publico','Show','2026-12-13','Curitiba','PR',1000,1000)", ana)

sem = con.execute("select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity").fetchall()
confere("todas as tabelas têm proteção ligada", sem, [])
print(f"{ok} testes passaram, {falhas} falharam")
sys.exit(1 if falhas else 0)
