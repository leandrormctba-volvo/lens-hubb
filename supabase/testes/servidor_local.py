"""Servidor de teste: entrega o site e imita o pedaço do Supabase que ele usa, com o banco e as regras de verdade.
Só para desenvolvimento, em http://localhost:8768/real/ . As contas são inventadas e somem a cada início.
Uso: python servidor_local.py <pasta-temporaria>"""
import base64
import json
import re
import sys
import time
import uuid
from email import message_from_bytes
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qsl, unquote, urlsplit

import pgserver
import psycopg
from psycopg.types.json import Jsonb

RAIZ = Path(__file__).resolve().parents[2]
TMP = Path(sys.argv[1])
uri = pgserver.get_server(str(TMP / "pg")).get_uri()
with psycopg.connect(uri, autocommit=True) as adm:
    adm.execute("drop database if exists site with (force)")
    adm.execute("create database site")
URI = uri.rsplit("/", 1)[0] + "/site"
imitacao = (Path(__file__).parent / "testar_regras.py").read_text(encoding="utf-8")
with psycopg.connect(URI, autocommit=True) as c:
    for nome in ("IMITACAO", "CRIPTO_FALSA"):
        c.execute(re.search(nome + r' = """(.*?)"""', imitacao, re.S).group(1))
    for m in sorted((RAIZ / "supabase" / "migrations").glob("*.sql")):
        c.execute(m.read_text(encoding="utf-8").replace("create extension if not exists pgcrypto with schema extensions;", ""))
SENHAS, ARQUIVOS, LINKS = {}, {}, {}
NOME = re.compile(r"^[a-z_]+$")


def token(uid):
    b = lambda d: base64.urlsafe_b64encode(json.dumps(d).encode()).rstrip(b"=").decode()
    return f"{b({'alg': 'HS256', 'typ': 'JWT'})}.{b({'sub': uid, 'role': 'authenticated', 'exp': int(time.time()) + 3600})}.teste"


class H(SimpleHTTPRequestHandler):
    def __init__(self, *a):
        super().__init__(*a, directory=str(RAIZ))

    def log_message(self, f, *a):
        if len(a) > 1 and str(a[1]) >= "400":
            print(f % a, flush=True)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def manda(self, code, obj=None, tipo="application/json"):
        b = obj if isinstance(obj, bytes) else json.dumps(obj, default=str).encode()
        self.send_response(code)
        self.send_header("Content-Type", tipo)
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def uid(self):
        p = (self.headers.get("Authorization") or "").replace("Bearer ", "").split(".")
        return json.loads(base64.urlsafe_b64decode(p[1] + "==")).get("sub") if len(p) == 3 else None

    def sql(self, q, p=()):
        u = self.uid()
        with psycopg.connect(URI) as c:
            c.execute("select set_config('request.uid', %s, true), set_config('request.headers', %s, true)", (u or "", json.dumps({k.lower(): v for k, v in self.headers.items()})))
            c.execute("set local role " + ("authenticated" if u else "anon"))
            cur = c.execute(q, p)
            return cur.fetchall() if cur.description else cur.rowcount

    def onde(self, qs):
        w, p, fim, lim, off, sel = [], [], "", None, None, "*"
        for k, v in qs:
            if k == "select":
                sel = v
                assert re.fullmatch(r"[\w,*]+", v), v
            elif k == "order":
                col, *d = v.split(".")
                assert NOME.match(col)
                fim = f" order by {col} {'desc' if 'desc' in d else 'asc'}"
            elif k == "limit":
                lim = int(v)
            elif k == "offset":
                off = int(v)
            elif k == "columns":
                pass
            else:
                assert NOME.match(k), k
                op, x = v.split(".", 1)
                if op == "eq":
                    w.append(f"{k}::text = %s")
                    p.append(x)
                elif op == "in":
                    w.append(f"{k}::text = any(%s)")
                    p.append([i.strip('"') for i in x.strip("()").split(",")])
                else:
                    raise AssertionError(v)
        # O Supabase devolve no máximo 1000 linhas por vez.
        return sel, (" where " + " and ".join(w) if w else ""), p, fim + f" limit {min(lim or 1000, 1000)}" + (f" offset {off}" if off else "")

    def rest(self, u, corpo):
        nome, qs = u.path.split("/rest/v1/")[1], parse_qsl(u.query)
        J = lambda q, p: [r[0] for r in self.sql(q, p)]
        if nome.startswith("rpc/"):
            f = nome[4:]
            assert NOME.match(f)
            a = json.loads(corpo or "{}")
            chama = f"public.{f}({', '.join(f'{k} => %s' for k in a)})"
            ps = list(a.values())
            meta = psycopg.connect(URI).execute("select proretset, prorettype::regtype::text, proargtypes::regtype[]::text[] from pg_proc where proname = %s", (f,)).fetchone()
            tipos = meta[2]
            chama = f"public.{f}({', '.join(f'{k} => %s::{t}' for k, t in zip(a, tipos))})"
            if meta[0]:
                r = J(f"select to_json(t) from {chama} t", ps)
                return self.manda(200, r)
            r = self.sql(f"select {chama}", ps)
            return self.manda(204, b"") if meta[1] == "void" else self.manda(200, r[0][0])
        assert NOME.match(nome)
        sel, w, p, fim = self.onde(qs)
        if self.command == "GET":
            return self.manda(200, J(f"select to_json(t) from (select {sel} from public.{nome}{w}{fim}) t", p))
        quer = "return=representation" in (self.headers.get("Prefer") or "")
        ret = f" returning {sel}" if quer else ""
        if self.command == "DELETE":
            self.sql(f"delete from public.{nome}{w}", p)
            return self.manda(204, b"")
        d = json.loads(corpo)
        assert all(NOME.match(k) for k in d)
        if self.command == "PATCH":
            self.sql(f"update public.{nome} set {', '.join(f'{k} = %s' for k in d)}{w}", list(d.values()) + p)
            return self.manda(204, b"")
        q = f"insert into public.{nome} ({', '.join(d)}) values ({', '.join(['%s'] * len(d))}){ret}"
        if quer:
            return self.manda(201, J(f"with t as ({q}) select to_json(t) from t", list(d.values())))
        self.sql(q, list(d.values()))
        return self.manda(201, b"")

    def auth(self, u, corpo):
        rota = u.path.split("/auth/v1/")[1]
        d = json.loads(corpo or "{}")
        user = lambda i, e: {"id": i, "aud": "authenticated", "role": "authenticated", "email": e, "user_metadata": {}, "app_metadata": {}, "identities": [], "created_at": "2026-01-01T00:00:00Z"}
        sess = lambda i, e: {"access_token": token(i), "token_type": "bearer", "expires_in": 3600, "expires_at": int(time.time()) + 3600, "refresh_token": i, "user": user(i, e)}
        if rota == "signup":
            if d["email"] in SENHAS:
                return self.manda(422, {"code": 422, "error_code": "user_already_exists", "msg": "User already registered"})
            i = str(uuid.uuid4())
            with psycopg.connect(URI, autocommit=True) as c:
                c.execute("insert into auth.users values (%s, %s, %s)", (i, d["email"], Jsonb(d.get("data") or {})))
            SENHAS[d["email"]] = (i, d["password"])
            return self.manda(200, sess(i, d["email"]))
        if rota == "token":
            i, s = SENHAS.get(d.get("email"), (None, None))
            if i and s == d["password"]:
                return self.manda(200, sess(i, d["email"]))
            return self.manda(400, {"code": 400, "error_code": "invalid_credentials", "msg": "Invalid login credentials"})
        eu = self.uid()
        email = next((e for e, (i, _) in SENHAS.items() if i == eu), "")
        if rota == "user" and eu:
            if self.command == "PUT":
                SENHAS[email] = (eu, d["password"])
            return self.manda(200, user(eu, email))
        if rota in ("logout", "recover"):
            return self.manda(200, {})
        return self.manda(401, {"msg": "sem sessão"})

    def arquivos(self, u, corpo):
        r = unquote(u.path.split("/storage/v1/object/")[1])
        if r.startswith("sign/"):  # link temporário: só sai se a regra do banco deixar ler o arquivo
            r = r[5:]
            if self.command == "GET":
                b = ARQUIVOS.get(r) if dict(parse_qsl(u.query)).get("token") == LINKS.get(r) else None
                return self.manda(200, b, "image/jpeg") if b else self.manda(400, {"message": "link inválido"})

            def link(n):
                balde, _, nome = n.partition("/")
                if not self.sql("select 1 from storage.objects where bucket_id = %s and name = %s", (balde, nome)):
                    return None
                LINKS[n] = uuid.uuid4().hex
                return f"/object/sign/{n}?token={LINKS[n]}"
            d = json.loads(corpo)
            if "paths" in d:
                return self.manda(200, [{"path": p, "signedURL": link(f"{r}/{p}"), "error": None} for p in d["paths"]])
            l = link(r)
            return self.manda(200, {"signedURL": l}) if l else self.manda(400, {"statusCode": "404", "error": "not_found", "message": "Object not found"})
        if self.command == "GET":
            b = ARQUIVOS.get(r.removeprefix("public/")) if r.startswith("public/previas/") else None
            return self.manda(200, b, "image/jpeg") if b else self.manda(404, {"message": "not found"})
        balde, _, nome = r.partition("/")
        if self.command == "DELETE":
            fora = []
            for n in json.loads(corpo)["prefixes"]:
                with psycopg.connect(URI) as c:
                    c.execute("select set_config('request.uid', %s, true)", (self.uid() or "",))
                    c.execute("set local role authenticated")
                    if c.execute("delete from storage.objects where bucket_id = %s and name = %s", (balde, n)).rowcount:
                        ARQUIVOS.pop(f"{balde}/{n}", None)
                        fora.append({"name": n})
            return self.manda(200, fora)
        msg = message_from_bytes(b"Content-Type: " + self.headers["Content-Type"].encode() + b"\r\n\r\n" + corpo)
        dado = next(p.get_payload(decode=True) for p in msg.get_payload() if p.get_content_type() == "image/jpeg")
        self.sql("insert into storage.objects (bucket_id, name) values (%s, %s)", (balde, nome))
        ARQUIVOS[f"{balde}/{nome}"] = dado
        return self.manda(200, {"Key": r, "Id": str(uuid.uuid4())})

    def tudo(self):
        u = urlsplit(self.path)
        corpo = self.rfile.read(int(self.headers.get("Content-Length") or 0))
        try:
            if u.path == "/assets/js/config.js":
                return self.manda(200, b"const LENSHUBB_CONFIG = { url: location.origin, chavePublica: 'teste' };", "text/javascript")
            if u.path == "/teste/admin":  # equivale ao comando que o dono roda no painel do Supabase
                with psycopg.connect(URI, autocommit=True) as c:
                    c.execute("update public.perfis set papel = 'admin' where id = %s", (SENHAS[parse_qsl(u.query)[0][1]][0],))
                return self.manda(200, {})
            if u.path == "/teste/pagar":  # faz uma compra já paga, como o Mercado Pago vai confirmar no futuro
                d = json.loads(corpo)
                with psycopg.connect(URI, autocommit=True) as c:
                    c.execute("update public.fotografos set recebe_pagamento = true")
                n = self.sql("select public.criar_pedido(%s::uuid[])", (d["fotos"],))[0][0]
                with psycopg.connect(URI, autocommit=True) as c:
                    c.execute("select public.confirmar_pagamento(id, 'teste-' || id, total) from public.pedidos where id = %s", (n,))
                return self.manda(200, {"pedido": n})
            for p, f in (("/rest/v1/", self.rest), ("/auth/v1/", self.auth), ("/storage/v1/object/", self.arquivos)):
                if p in u.path:
                    return f(u, corpo)
            return super().do_GET() if self.command == "GET" else self.manda(404, {})
        except psycopg.Error as e:
            msg = e.diag.message_primary or str(e)
            print("banco:", e.sqlstate, msg, flush=True)
            return self.manda(400, {"code": e.sqlstate, "message": msg, "statusCode": "403"})

    do_GET = do_POST = do_PATCH = do_PUT = do_DELETE = tudo


print("pronto em http://localhost:8768/real/", flush=True)
ThreadingHTTPServer(("127.0.0.1", 8768), H).serve_forever()
