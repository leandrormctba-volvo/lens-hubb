/* Lens Hubb, versão real: contas, fotógrafos, eventos e fotos vêm do banco (Supabase).
   Quem decide o que cada pessoa pode ver ou mudar são as regras do banco, em supabase/migrations. */
(function () {
  'use strict';
  const sb = supabase.createClient(LENSHUBB_CONFIG.url, LENSHUBB_CONFIG.chavePublica, { auth: { flowType: 'implicit', detectSessionInUrl: true, storageKey: 'lenshubb-conta' } });

  /* ================= Utilidades ================= */
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const main = $('#main');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const slug = (s) => norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50).replace(/-$/, '');
  const brl = (cent) => ((cent || 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const cents = (v) => Math.round(parseFloat(String(v).replace(',', '.')) * 100);
  const reais = (c) => (c / 100).toFixed(2);
  const dia = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
  const quando = (iso) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const initials = (n) => String(n || '?').split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  const firstName = (n) => String(n || '').split(' ')[0];
  const siteBase = () => location.href.split('#')[0].split('?')[0];
  const previa = (ev, foto) => sb.storage.from('previas').getPublicUrl(`${ev}/${foto}.jpg`).data.publicUrl;
  const CATEGORIAS = ['Corrida', 'Futebol', 'Vôlei', 'Tênis', 'Natação', 'Ciclismo', 'Show', 'Festa', 'Casamento', 'Formatura', 'Outro'];
  const ESPORTE = CATEGORIAS.slice(0, 6);
  const COLS_EV = 'id,fotografo_id,titulo,tipo,categoria,data,local,cidade,uf,preco,preco_pacote,oculto,removido,capa';
  const ICON = {
    pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="9.5" r="2.5" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
    cal: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3.5 10h17M8 3v4M16 3v4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    camera: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8h4l1.6-2.5h6.8L17 8h4v11H3z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><circle cx="12" cy="13" r="3.4" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
    search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="m20 20-3.5-3.5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
    home: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11 12 4l8 7v9h-5v-6H9v6H4z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
    card: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="5" width="19" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M2.5 10h19M6 15h4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    site: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3.5 12h17M12 3.5c2.5 2.5 2.5 14.5 0 17M12 3.5c-2.5 2.5-2.5 14.5 0 17" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
    out: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };
  let toastTimer;
  function toast(msg) { const t = $('.toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 4000); }

  /* Mensagens do servidor em português. As do banco já vêm prontas (código P0001). */
  function msgErro(e) {
    const m = String((e && e.message) || e), c = e && e.code;
    if (c === 'P0001') return m;
    if (/invalid login credentials/i.test(m)) return 'E-mail ou senha incorretos.';
    if (/not confirmed/i.test(m)) return 'Confirme seu e-mail antes de entrar. Procure a mensagem na caixa de entrada e no spam.';
    if (/already registered/i.test(m)) return 'Este e-mail já tem conta. Use “Entrar” ou “Esqueci minha senha”.';
    if (/rate limit|only request this after/i.test(m)) return 'Muitos pedidos de e-mail em pouco tempo. Espere alguns minutos e tente de novo.';
    if (/different from the old/i.test(m)) return 'A nova senha precisa ser diferente da atual.';
    if (/password/i.test(m)) return 'Esta senha não foi aceita. Use 8 ou mais caracteres, com letras e números.';
    if (c === '23505') return 'Este nome de página já está em uso. Escolha outro.';
    if (c === '42501') return 'Você não tem permissão para fazer isso.';
    if (/fetch|network/i.test(m)) return 'Sem conexão com o servidor. Confira sua internet e tente de novo.';
    console.error(e); return 'Não deu certo. Tente de novo em alguns instantes.';
  }
  async function ok(q) { const { data, error } = await q; if (error) throw error; return data; }
  /* Liga um formulário: trava o botão durante o envio e mostra o erro no lugar certo. */
  function onSubmit(form, fn) {
    form.onsubmit = async (e) => {
      e.preventDefault(); const err = $('.form-error', form), b = $('button[type=submit]', form); err.textContent = ''; if (b.disabled) return;
      b.disabled = true;
      try { const problema = await fn(); if (typeof problema === 'string') err.textContent = problema; } catch (x) { err.textContent = msgErro(x); }
      b.disabled = false;
    };
  }

  /* ================= Quem está usando ================= */
  let me = null;   // { id, email, nome, telefone, papel, fotografo }
  async function loadMe(session) {
    if (!session) { me = null; renderAuth(); return; }
    const u = session.user, p = (await ok(sb.from('perfis').select('id,nome,telefone,papel').eq('id', u.id)))[0];
    const f = p && p.papel === 'fotografo' ? (await ok(sb.from('fotografos').select('*').eq('id', u.id)))[0] : null;
    me = p ? { id: u.id, email: u.email, nome: p.nome, telefone: p.telefone, papel: p.papel, fotografo: f || null } : null;
    renderAuth();
  }
  const refreshMe = async () => loadMe((await sb.auth.getSession()).data.session);
  const homeFor = () => !me ? '#/entrar' : me.papel === 'admin' ? '#/admin' : me.papel === 'fotografo' ? '#/painel' : '#/conta';
  function renderAuth() {
    $('.auth-slot').innerHTML = me ? `<a class="user-chip" href="${homeFor()}"><span class="avatar">${esc(initials(me.fotografo ? me.fotografo.marca : me.nome || me.email))}</span><span class="nm">${me.papel === 'cliente' ? esc(firstName(me.nome) || 'Minha conta') : 'Meu painel'}</span></a>`
      : '<a class="text" href="#/entrar">Entrar</a><a class="btn small" href="#/cadastro">Cadastre-se</a>';
  }

  /* ================= Carrinho (fica neste navegador) ================= */
  const getCart = () => { try { return JSON.parse(localStorage.getItem('lenshubb-carrinho')) || []; } catch (e) { return []; } };
  const setCart = (c) => { localStorage.setItem('lenshubb-carrinho', JSON.stringify(c)); badge(); };
  const inCart = (id) => getCart().some((x) => x.foto === id);
  function badge() { const n = getCart().length, b = $('.cart-count'); b.textContent = n; b.hidden = !n; }
  const pacote = (n, preco, pac) => n >= 4 ? Math.min(n * preco, pac) : n * preco;

  /* ================= Componentes ================= */
  const field = (id, label, attrs = '', hint = '', cls = '') => `<div class="field ${cls}"><label for="${id}">${label}</label><input id="${id}" class="input" ${attrs}>${hint ? `<p class="hint">${hint}</p>` : ''}</div>`;
  const pwField = (id, label, auto) => `<div class="field"><label for="${id}">${label}</label><div class="pw-wrap"><input id="${id}" class="input" type="password" autocomplete="${auto}"><button type="button">Mostrar</button></div></div>`;
  const bindPw = () => $$('.pw-wrap', main).forEach((w) => { const i = $('input', w), b = $('button', w); b.onclick = () => { const s = i.type === 'password'; i.type = s ? 'text' : 'password'; b.textContent = s ? 'Ocultar' : 'Mostrar'; }; });
  const senhaRuim = (p) => p.length < 8 ? 'A senha precisa ter pelo menos 8 caracteres.' : !/[a-zA-Z]/.test(p) || !/\d/.test(p) ? 'Use letras e números na senha.' : '';
  const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
  const mask = (v) => { const d = v.replace(/\D/g, '').slice(0, 11); return d.length <= 2 ? d : d.length <= 7 ? `(${d.slice(0, 2)}) ${d.slice(2)}` : `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`; };
  const empty = (t, p, b = '') => `<div class="empty"><h2>${t}</h2><p>${p}</p>${b}</div>`;
  const table = (heads, rows) => `<div class="table-wrap"><table class="data"><thead><tr>${heads.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td data-label="${heads[i]}"><span>${c}</span></td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const status = (cls, t) => `<span class="status ${cls}">${t}</span>`;
  const capa = (e, ja) => e.capa ? `<img src="${previa(e.id, e.capa)}" alt="" ${ja ? '' : 'loading="lazy"'}>` : '<img src="../assets/img/lenshubb-icone.svg" alt="" style="object-fit:contain;padding:22%">';
  const local = (e) => `${e.local && e.local !== e.cidade ? esc(e.local) + ', ' : ''}${esc(e.cidade)} – ${esc(e.uf)}`;
  const card = (e, marca) => `<a class="card" href="#/evento/${e.id}"><div class="cover">${capa(e)}<span class="tag sale">${brl(e.preco)} por foto</span></div><div class="body"><h2>${esc(e.titulo)}</h2>
      <span class="meta-line">${ICON.pin}<span>${local(e)}</span></span><span class="meta-line">${ICON.cal}<span>${dia(e.data)}</span></span><span class="meta-line">${ICON.camera}<span>${esc(marca)}</span></span></div></a>`;
  function modal(html) {
    const m = document.createElement('div'); m.className = 'modal-back';
    m.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${html}<div><button class="btn small outline m-close">Fechar</button></div></div>`; document.body.appendChild(m);
    const close = () => { m.remove(); document.removeEventListener('keydown', k); }, k = (e) => { if (e.key === 'Escape') close(); };
    m.onclick = (e) => { if (e.target === m || e.target.classList.contains('m-close')) close(); }; document.addEventListener('keydown', k); $('.m-close', m).focus();
  }
  function share(url, titulo) {
    if (navigator.clipboard) navigator.clipboard.writeText(url).catch(() => {});
    modal(`<h2>Link de “${esc(titulo)}”</h2><p class="muted">Copie e mande no grupo do evento, no Instagram ou no WhatsApp.</p><input class="input" readonly value="${esc(url)}">`);
  }
  function lightbox(fotos, start, ev, depois, modo) {
    const m = modo || { src: (f) => previa(ev.id, f.id), texto: (f) => inCart(f.id) ? 'Tirar do carrinho' : `Adicionar ao carrinho (${brl(ev.preco)})`, age: (f) => toggle(ev, f) };
    let i = start; const lb = document.createElement('div'); lb.className = 'lightbox'; lb.setAttribute('role', 'dialog'); lb.setAttribute('aria-modal', 'true');
    lb.innerHTML = `<div class="lightbox-inner protected"><img alt="" style="max-width:min(960px,calc(100vw - 2.4rem));max-height:calc(100vh - 8rem);border-radius:6px"><button class="lb-nav lb-prev" aria-label="Foto anterior">‹</button><button class="lb-nav lb-next" aria-label="Próxima foto">›</button></div>
      <div class="lightbox-bar"><span class="num"></span><span style="display:flex;gap:.5rem;flex-wrap:wrap"><button class="btn small act"></button><button class="btn small outline fechar">Fechar</button></span></div>`;
    document.body.appendChild(lb);
    const show = () => { const f = fotos[i]; $('img', lb).src = m.src(f); $('.num', lb).textContent = `Foto ${f.numero}`; $('.act', lb).textContent = m.texto(f); };
    const go = (d) => { i = (i + d + fotos.length) % fotos.length; show(); }, close = () => { lb.remove(); document.removeEventListener('keydown', k); depois(); };
    const k = (e) => { if (e.key === 'Escape') close(); if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); };
    $('.lb-prev', lb).onclick = () => go(-1); $('.lb-next', lb).onclick = () => go(1); $('.fechar', lb).onclick = close; lb.onclick = (e) => { if (e.target === lb) close(); };
    $('.act', lb).onclick = () => { m.age(fotos[i]); show(); }; document.addEventListener('keydown', k); show(); $('.fechar', lb).focus();
  }
  function toggle(ev, f) {
    const c = getCart();
    setCart(inCart(f.id) ? c.filter((x) => x.foto !== f.id) : c.concat({ foto: f.id, numero: f.numero, ev: ev.id, titulo: ev.titulo, preco: ev.preco, pacote: ev.preco_pacote, dono: ev.fotografo_id, marca: ev.marca }));
  }
  document.addEventListener('contextmenu', (e) => { if (e.target.closest('.protected')) { e.preventDefault(); toast('As prévias são protegidas.'); } });
  document.addEventListener('dragstart', (e) => { if (e.target.closest('.protected')) e.preventDefault(); });

  /* ================= Telas do site ================= */
  const views = {};
  let vez = 0;                                   // evita que uma tela lenta escreva por cima da seguinte
  const atual = () => { const v = vez; return () => v === vez; };
  const marcas = async (evs) => { const ids = [...new Set(evs.map((e) => e.fotografo_id))]; return ids.length ? Object.fromEntries((await ok(sb.from('fotografos').select('id,marca,endereco,situacao').in('id', ids))).map((f) => [f.id, f])) : {}; };
  const emVenda = () => sb.from('eventos').select(COLS_EV).eq('tipo', 'publico').eq('oculto', false).eq('removido', false).order('data', { ascending: false }).limit(300);

  views[''] = async () => {
    const vivo = atual(), todos = await ok(emVenda()), m = await marcas(todos); if (!vivo()) return;
    const evs = todos.filter((e) => e.capa && m[e.fotografo_id]);
    main.innerHTML = `<section class="finder-hero"><div class="wrap"><h1>Você estava lá. Sua foto está aqui.</h1><p class="lead">Busque o evento, encontre você pelo número ou pelo nome e escolha suas fotos.</p>
        <div class="searchbar" role="search"><input id="q" class="input" type="search" placeholder="Procure pelo evento em que participou" aria-label="Procure pelo evento em que participou" autocomplete="off">${ICON.search}</div></div></section>
      <div class="wrap"><div class="toolbar"><span class="count" aria-live="polite"></span><div class="filters">
        <label class="filter">Cidade:<select id="fc"><option value="">Todas</option>${[...new Set(evs.map((e) => e.cidade))].sort().map((c) => `<option>${esc(c)}</option>`).join('')}</select></label>
        <label class="filter">Categoria:<select id="fk"><option value="">Todas</option>${CATEGORIAS.filter((c) => evs.some((e) => e.categoria === c)).map((c) => `<option>${c}</option>`).join('')}</select></label></div></div>
        <div class="cards" style="padding-bottom:1rem"></div>
        <section class="sell-strip" style="margin-bottom:3rem"><div><h2>É fotógrafo? Venda as fotos do seu evento aqui</h2><p>Crie sua página, envie as fotos e defina o preço.</p></div><a class="btn" href="#/para-fotografos">Quero vender minhas fotos</a></section></div>`;
    const render = () => {
      const q = norm($('#q').value).split(/\s+/).filter(Boolean), c = $('#fc').value, k = $('#fk').value;
      const l = evs.filter((e) => (!c || e.cidade === c) && (!k || e.categoria === k) && q.every((w) => norm(`${e.titulo} ${e.cidade} ${e.local} ${e.categoria} ${m[e.fotografo_id].marca}`).includes(w)));
      $('.count').textContent = `${l.length} ${l.length === 1 ? 'evento' : 'eventos'}`;
      $('.cards').innerHTML = l.map((e) => card(e, m[e.fotografo_id].marca)).join('') || `<div style="grid-column:1/-1">${evs.length ? empty('Nenhum evento encontrado', 'Confira o nome ou mude os filtros.') : empty('Os primeiros eventos estão chegando', 'Assim que um fotógrafo publicar, o evento aparece aqui.')}</div>`;
    };
    $('#q').oninput = render; $('#fc').onchange = render; $('#fk').onchange = render; render();
  };

  views.evento = async ([id]) => {
    const vivo = atual(); if (!/^[0-9a-f-]{36}$/.test(id || '')) return views.nada();
    const ev = (await ok(sb.from('eventos').select(COLS_EV).eq('id', id)))[0]; if (!vivo()) return; if (!ev) return views.nada();
    if (ev.tipo === 'privado') { if (me && ev.fotografo_id === me.id) location.replace(`#/painel/galerias?id=${ev.id}`); else views.nada(); return; }
    const dono = (await marcas([ev]))[ev.fotografo_id]; ev.marca = dono ? dono.marca : ''; if (!vivo()) return;
    const esporte = ESPORTE.includes(ev.categoria), POR = 48; let fotos = [], filtro = null, acabou = false;
    const noAr = !ev.oculto && !ev.removido && !!dono && dono.situacao === 'ativo';
    main.innerHTML = `<div class="wrap"><p class="crumbs"><a href="#/">Encontrar fotos</a> / ${esc(ev.titulo)}</p>
      <section class="event-head">${capa(ev, true)}<div><h1>${esc(ev.titulo)}</h1><div class="meta"><span class="meta-line">${ICON.pin}<span>${local(ev)}</span></span><span class="meta-line">${ICON.cal}<span>${dia(ev.data)}</span></span>
        <span class="meta-line by">${ICON.camera}<span>Fotos de <a href="#/fotografo/${esc(dono ? dono.endereco : '')}">${esc(ev.marca)}</a></span></span></div>
        ${noAr ? '' : '<p class="notice" style="margin:.8rem 0 0">Prévia: este evento ainda não aparece para o público.</p>'}
        <div class="price-line"><span class="pill accent">${brl(ev.preco)} por foto</span><span class="pill">4 ou mais: no máximo ${brl(ev.preco_pacote)}</span></div></div></section>
      <form class="finder busca"><div class="finder-row">${field('bt', esporte ? 'Seu número ou nome' : 'Seu nome', `autocomplete="off" placeholder="${esporte ? 'Ex.: 1287 ou Mariana' : 'Ex.: Mariana'}"`)}<button class="btn" type="submit">Buscar</button><button class="btn outline todas" type="button" hidden>Ver todas</button></div>
        <p class="finder-note">A busca depende das marcações do fotógrafo. Se não achar, veja todas as fotos.</p><p class="form-error" aria-live="assertive"></p></form>
      <div class="pack-slot"></div><div class="result-head"><h2 class="rt">Todas as fotos</h2></div><div class="grid protected"></div><p style="text-align:center;padding-bottom:2rem"><button class="btn outline mais" hidden>Carregar mais fotos</button></p></div>`;
    const pinta = () => {
      $('.grid').innerHTML = fotos.map((f, i) => `<figure class="tile ${inCart(f.id) ? 'selected' : ''}"><div class="frame" data-o="${i}" role="button" tabindex="0" aria-label="Ampliar foto ${f.numero}"><img src="${previa(ev.id, f.id)}" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover"></div>
        <figcaption class="meta"><span class="num">Foto ${f.numero}</span><button class="btn small ${inCart(f.id) ? '' : 'outline'}" data-c="${i}">${inCart(f.id) ? '✓ No carrinho' : brl(ev.preco)}</button></figcaption></figure>`).join('')
        || `<div style="grid-column:1/-1">${filtro ? empty('Nenhuma foto encontrada', 'Confira o número ou o nome, ou veja todas as fotos do evento.') : empty('As fotos ainda não chegaram', 'O fotógrafo está preparando este evento. Volte em breve.')}</div>`;
      $('.mais').hidden = acabou;
      const faltam = fotos.filter((f) => !inCart(f.id)), todos = filtro && fotos.length >= 4 && faltam.length;
      $('.pack-slot').innerHTML = todos ? `<div class="pack-offer"><span>Leve as ${fotos.length} fotos por <b>${brl(pacote(fotos.length, ev.preco, ev.preco_pacote))}</b></span><button class="btn small leva">Adicionar todas ao carrinho</button></div>` : '';
      if (todos) $('.leva').onclick = () => { faltam.forEach((f) => toggle(ev, f)); pinta(); toast('Fotos no carrinho.'); };
      $$('[data-c]').forEach((b) => b.onclick = () => { toggle(ev, fotos[+b.dataset.c]); pinta(); });
      $$('[data-o]').forEach((d) => { const abre = () => lightbox(fotos, +d.dataset.o, ev, pinta); d.onclick = abre; d.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abre(); } }; });
    };
    async function carrega() {
      let q = sb.from('fotos').select('id,numero').eq('evento_id', ev.id).eq('pronta', true);
      if (filtro) q = q.in('id', filtro.slice(fotos.length, fotos.length + POR)); else q = q.order('numero').range(fotos.length, fotos.length + POR - 1);
      const novas = filtro && !filtro.length ? [] : await ok(q); if (!vivo()) return;
      fotos = fotos.concat(novas); acabou = filtro ? fotos.length >= filtro.length || !novas.length : novas.length < POR; if (filtro) fotos.sort((a, b) => a.numero - b.numero); pinta();
    }
    $('.mais').onclick = (e) => { e.target.disabled = true; carrega().catch((x) => toast(msgErro(x))).finally(() => { e.target.disabled = false; }); };
    onSubmit($('.busca'), async () => {
      const t = $('#bt').value.trim(); if (!t) { filtro = null; fotos = []; $('.rt').textContent = 'Todas as fotos'; $('.todas').hidden = true; return carrega(); }
      if (!/^\d+$/.test(t) && t.length < 3) return 'Digite pelo menos 3 letras do nome.';
      filtro = (await ok(sb.rpc('buscar_fotos', { p_evento: ev.id, p_termo: t }))).map((x) => typeof x === 'string' ? x : x.buscar_fotos);
      if (!vivo()) return; fotos = []; $('.rt').textContent = `Resultado para “${t}”`; $('.todas').hidden = false; await carrega();
    });
    $('.todas').onclick = () => { $('#bt').value = ''; $('.busca').requestSubmit(); };
    await carrega();
  };

  views.fotografos = async () => {
    const vivo = atual(), [fs, evs] = await Promise.all([ok(sb.from('fotografos').select('id,marca,endereco,cidade,uf,bio').eq('situacao', 'ativo').order('marca').limit(300)), ok(emVenda())]); if (!vivo()) return;
    main.innerHTML = `<div class="wrap"><div class="page-title"><h1>Fotógrafos</h1><p>Cada fotógrafo tem a própria página, com os eventos que ele fotografou.</p></div>
      ${fs.length ? `<div class="ph-list">${fs.map((f) => { const n = evs.filter((e) => e.fotografo_id === f.id && e.capa), c = n[0]; return `<a class="ph-card" href="#/fotografo/${esc(f.endereco)}">${c ? `<img src="${previa(c.id, c.capa)}" alt="" loading="lazy">` : ''}<div><h2>${esc(f.marca)}</h2><p>${esc(f.bio)}</p><span class="meta-line">${ICON.pin}<span>${esc(f.cidade)} – ${esc(f.uf)}</span></span><span class="meta-line">${ICON.cal}<span>${n.length} ${n.length === 1 ? 'evento' : 'eventos'}</span></span></div></a>`; }).join('')}</div>`
        : empty('Os primeiros fotógrafos estão chegando', 'É fotógrafo? Crie sua página agora.', '<a class="btn" href="#/para-fotografos">Quero vender minhas fotos</a>')}</div>`;
  };
  views.fotografo = async ([end]) => {
    const vivo = atual(), f = (await ok(sb.from('fotografos').select('id,marca,endereco,cidade,uf,bio,situacao').eq('endereco', end || '')))[0]; if (!vivo()) return; if (!f) return views.nada();
    const evs = (await ok(emVenda().eq('fotografo_id', f.id))).filter((e) => e.capa); if (!vivo()) return;
    main.innerHTML = `<div class="wrap"><section class="ph-head"><div><h1>${esc(f.marca)}</h1><p>${esc(f.bio)}</p><span class="meta-line">${ICON.pin}<span>${esc(f.cidade)} – ${esc(f.uf)}</span></span></div></section>
      ${f.situacao === 'ativo' ? '' : '<p class="notice" style="margin-top:1rem">Prévia: esta página ainda não aparece para o público.</p>'}
      <div class="toolbar"><span class="count">${evs.length} ${evs.length === 1 ? 'evento' : 'eventos'}</span></div>${evs.length ? `<div class="cards" style="padding-bottom:2rem">${evs.map((e) => card(e, f.marca)).join('')}</div>` : empty('Nenhum evento publicado ainda', 'Os eventos aparecem aqui assim que tiverem fotos.')}</div>`;
    if (evs[0]) $('.ph-head').style.backgroundImage = `url("${previa(evs[0].id, evs[0].capa)}")`;
  };

  views['para-fotografos'] = async () => {
    const vivo = atual(), pct = Number((await ok(sb.from('configuracoes').select('comissao_pct')))[0].comissao_pct); if (!vivo()) return;
    const cta = me && me.papel !== 'cliente' ? `<a class="btn" href="${homeFor()}">Abrir meu painel</a>` : '<a class="btn" href="#/vender">Criar minha página</a>';
    main.innerHTML = `<section class="finder-hero"><div class="wrap"><h1>Você fotografa. A Lens Hubb vende.</h1><p class="lead">Hospede as fotos do seu evento numa página com a sua marca. Quem participou se encontra e escolhe as fotos.</p><div class="cta-row">${cta}</div></div></section>
      <div class="wrap"><section class="calc"><div><h2>Quanto você recebe</h2><p>A Lens Hubb fica com ${pct.toLocaleString('pt-BR')}% de cada venda, e o resto é seu.</p><p>A empresa de pagamento também cobra a taxa dela, que não está nesta conta.</p></div>
        <div class="calc-box"><div class="row2">${field('c1', 'Preço por foto (R$)', 'type="number" min="1" step="0.5" value="19.90"')}${field('c2', 'Fotos vendidas', 'type="number" min="1" value="100"')}</div><div class="calc-lines" aria-live="polite"></div></div></section>
      <section class="rules"><h2>Regras para vender</h2><ul style="margin-top:1rem"><li>Só envie fotos feitas por você ou que você tenha autorização para vender.</li><li>Combine com a organização do evento a permissão para fotografar e vender.</li><li>Fotos de crianças pedem autorização dos responsáveis.</li><li>Se alguém pedir para tirar uma foto do ar, retire. A Lens Hubb também pode remover eventos que descumpram as regras.</li></ul><div class="cta-row">${cta}</div></section></div>`;
    const calc = () => { const g = Math.max(0, cents($('#c1').value) || 0) * Math.max(0, Math.floor(+$('#c2').value || 0)), t = Math.round(g * pct / 100); $('.calc-lines').innerHTML = `<div><span>Total vendido</span><span>${brl(g)}</span></div><div><span>Comissão da Lens Hubb</span><span>− ${brl(t)}</span></div><div class="tot"><span>Sua parte</span><output>${brl(g - t)}</output></div>`; };
    $('#c1').oninput = calc; $('#c2').oninput = calc; calc();
  };

  /* ================= Galeria privada ================= */
  /* A senha vira um acesso de 12 horas, guardado só nesta aba. Ele vai no cabeçalho x-galeria, e o banco confere foto por foto. */
  const clienteGaleria = (acesso) => supabase.createClient(LENSHUBB_CONFIG.url, LENSHUBB_CONFIG.chavePublica, { global: { headers: { 'x-galeria': acesso } }, auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'lenshubb-galeria' } });
  async function assina(cli, ev, fotos) {
    const r = fotos.length ? await ok(cli.storage.from('galerias').createSignedUrls(fotos.map((f) => `${ev}/${f.id}.jpg`), 14400)) : [];
    r.forEach((x, i) => { fotos[i].url = x.signedUrl || ''; });
  }
  views.galeria = async ([id]) => {
    const vivo = atual(); if (!/^[0-9a-f-]{36}$/.test(id || '')) return views.nada();
    const chave = 'lenshubb-galeria-' + id, acesso = sessionStorage.getItem(chave), g = acesso ? await ok(sb.rpc('ver_galeria', { p_acesso: acesso })) : null; if (!vivo()) return;
    if (!g) {
      sessionStorage.removeItem(chave);
      authPage(`<form class="auth-form" novalidate><h1>Galeria privada</h1><p class="sub">Digite a senha que o fotógrafo passou para você.</p>${pwField('gs', 'Senha da galeria', 'off')}<p class="form-error" aria-live="assertive"></p><button class="btn block" type="submit">Ver as fotos</button></form>`);
      onSubmit($('form', main), async () => {
        const senha = $('#gs').value.trim(); if (!senha) return 'Digite a senha da galeria.';
        const r = await ok(sb.rpc('abrir_galeria', { p_galeria: id, p_senha: senha })); if (!vivo()) return;
        if (!r.ok) return r.motivo === 'espere' ? 'Muitas tentativas. Espere 15 minutos e tente de novo.' : 'Senha incorreta, ou a galeria saiu do ar. Confira com o fotógrafo.';
        sessionStorage.setItem(chave, r.acesso); await views.galeria([id]);
      });
      return;
    }
    const cli = clienteGaleria(acesso), POR = 48, marca = chave + '-escolha', escolha = new Set(JSON.parse(sessionStorage.getItem(marca) || '[]').filter((x) => g.fotos.some((f) => f.id === x))); let vistas = [];
    main.innerHTML = `<div class="wrap"><div class="page-title"><h1>${esc(g.titulo)}</h1><p>Galeria de ${esc(g.cliente)}, ${dia(g.data)}. Fotos de ${esc(g.marca)}.</p></div>
      <p>Escolha as fotos de que você gostou e envie a lista para o fotógrafo.</p><div class="grid protected" style="margin-top:1rem"></div><p style="text-align:center;padding:1rem 0"><button class="btn outline mais" hidden>Carregar mais fotos</button></p>
      ${g.fotos.length ? '<form class="box escolha" novalidate style="margin-bottom:3rem"><h2 class="qe" aria-live="polite"></h2><div class="field"><label for="er">Recado para o fotógrafo (opcional)</label><textarea id="er" class="input" maxlength="500"></textarea></div><p class="form-error" aria-live="assertive"></p><div><button class="btn" type="submit">Enviar seleção</button></div></form>' : ''}</div>`;
    document.title = `${g.titulo} | Lens Hubb`;
    const conta = () => { sessionStorage.setItem(marca, JSON.stringify([...escolha])); $('.qe').textContent = escolha.size ? `${escolha.size} ${escolha.size === 1 ? 'foto escolhida' : 'fotos escolhidas'}` : 'Nenhuma foto escolhida ainda'; };
    const troca = (f) => { if (!escolha.delete(f.id)) escolha.add(f.id); conta(); };
    const pinta = () => {
      $('.grid').innerHTML = vistas.map((f, i) => `<figure class="tile ${escolha.has(f.id) ? 'selected' : ''}"><div class="frame" data-o="${i}" role="button" tabindex="0" aria-label="Ampliar foto ${f.numero}"><img src="${esc(f.url)}" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover"></div>
        <figcaption class="meta"><span class="num">Foto ${f.numero}</span><button class="btn small ${escolha.has(f.id) ? '' : 'outline'}" data-c="${i}" aria-pressed="${escolha.has(f.id)}">${escolha.has(f.id) ? '✓ Escolhida' : 'Escolher'}</button></figcaption></figure>`).join('') || `<div style="grid-column:1/-1">${empty('As fotos ainda não chegaram', 'O fotógrafo está preparando a galeria. Volte em breve.')}</div>`;
      $('.mais').hidden = vistas.length >= g.fotos.length;
      $$('[data-c]').forEach((b) => b.onclick = () => { const i = +b.dataset.c; troca(vistas[i]); pinta(); $(`[data-c="${i}"]`).focus(); });
      $$('[data-o]').forEach((d) => { const abre = () => lightbox(vistas, +d.dataset.o, null, pinta, { src: (f) => f.url, texto: (f) => escolha.has(f.id) ? 'Tirar da seleção' : 'Escolher esta foto', age: troca }); d.onclick = abre; d.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abre(); } }; });
    };
    const carrega = async () => { const novas = g.fotos.slice(vistas.length, vistas.length + POR); await assina(cli, g.evento, novas); if (!vivo()) return; vistas = vistas.concat(novas); pinta(); };
    $('.mais').onclick = (e) => { e.target.disabled = true; carrega().catch((x) => toast(msgErro(x))).finally(() => { e.target.disabled = false; }); };
    if (g.fotos.length) {
      conta();
      onSubmit($('.escolha'), async () => {
        if (!escolha.size) return 'Escolha pelo menos uma foto.';
        await ok(sb.rpc('enviar_selecao', { p_acesso: acesso, p_fotos: [...escolha], p_recado: $('#er').value })); if (!vivo()) return;
        $('.escolha').innerHTML = `<h2>Seleção enviada</h2><p>${esc(g.marca)} recebeu sua lista com ${escolha.size} ${escolha.size === 1 ? 'foto' : 'fotos'}. Para combinar a entrega, fale direto com o fotógrafo.</p><div><button class="btn outline" type="button">Mudar a seleção</button></div>`;
        $('.escolha button').onclick = () => views.galeria([id]).catch((e) => toast(msgErro(e)));
      });
    }
    await carrega();
  };

  /* O carrinho fica no navegador; preço e disponibilidade são sempre conferidos no banco. */
  async function confereCarrinho() {
    const c = getCart(); if (!c.length) return; const achadas = [];
    for (let i = 0; i < c.length; i += 100) achadas.push(...await ok(sb.from('fotos').select('id,numero,evento_id').eq('pronta', true).in('id', c.slice(i, i + 100).map((x) => x.foto))));
    const ids = [...new Set(achadas.map((f) => f.evento_id))], evs = ids.length ? await ok(sb.from('eventos').select(COLS_EV).in('id', ids)) : [], m = await marcas(evs);
    const novo = achadas.flatMap((f) => { const e = evs.find((x) => x.id === f.evento_id); return e && !e.oculto && !e.removido && m[e.fotografo_id] ? [{ foto: f.id, numero: f.numero, ev: e.id, titulo: e.titulo, preco: e.preco, pacote: e.preco_pacote, dono: e.fotografo_id, marca: m[e.fotografo_id].marca }] : []; }).sort((a, b) => a.titulo.localeCompare(b.titulo) || a.numero - b.numero);
    if (novo.length < c.length) toast('Algumas fotos saíram do ar e foram tiradas do carrinho.');
    else if (novo.some((n) => c.find((x) => x.foto === n.foto).preco !== n.preco)) toast('O preço de algumas fotos mudou. O carrinho já está atualizado.');
    setCart(novo);
  }
  views.carrinho = async () => {
    const vivo = atual(); await confereCarrinho(); if (!vivo()) return;
    const c = getCart(), donos = [...new Set(c.map((x) => x.dono))];
    if (!c.length) { main.innerHTML = `<div class="wrap"><div class="page-title"><h1>Carrinho</h1></div>${empty('Seu carrinho está vazio', 'Encontre seu evento e adicione as fotos em que você aparece.', '<a class="btn" href="#/">Encontrar fotos</a>')}</div>`; return; }
    main.innerHTML = `<div class="wrap"><div class="page-title"><h1>Carrinho</h1>${donos.length > 1 ? '<p>Suas fotos são de fotógrafos diferentes, por isso serão pagamentos separados.</p>' : ''}</div>${donos.map((d) => {
      const meus = c.filter((x) => x.dono === d), evs = [...new Set(meus.map((x) => x.ev))], cheio = meus.reduce((s, x) => s + x.preco, 0), total = evs.reduce((s, e) => { const l = meus.filter((x) => x.ev === e); return s + pacote(l.length, l[0].preco, l[0].pacote); }, 0);
      return `<section class="cart"><div>${evs.map((e) => { const l = meus.filter((x) => x.ev === e); return `<h2 style="font-size:1.05rem;margin:0 0 .6rem">${esc(l[0].titulo)}</h2><ul class="cart-items protected" style="margin-bottom:1.2rem">${l.map((x) => `<li><img src="${previa(x.ev, x.foto)}" alt="" style="width:96px;aspect-ratio:3/2;object-fit:cover;border-radius:4px"><b>Foto ${x.numero}</b><span style="text-align:right"><b>${brl(x.preco)}</b><br><button class="link-btn" data-rm="${x.foto}" style="font-size:13px">Remover</button></span></li>`).join('')}</ul>`; }).join('')}</div>
        <aside class="summary"><b>${esc(meus[0].marca)}</b><div class="row"><span>${meus.length} ${meus.length === 1 ? 'foto' : 'fotos'}</span><span>${brl(cheio)}</span></div>${total < cheio ? `<div class="row" style="color:var(--ok)"><span>Desconto de pacote</span><span>− ${brl(cheio - total)}</span></div>` : ''}<div class="row total"><span>Total</span><span>${brl(total)}</span></div>
        <button class="btn block" disabled>Pagar</button><p class="hint">O pagamento ainda não está ligado. Suas fotos ficam guardadas no carrinho, neste navegador.</p></aside></section>`; }).join('')}</div>`;
    $$('[data-rm]').forEach((b) => b.onclick = () => { setCart(getCart().filter((x) => x.foto !== b.dataset.rm)); views.carrinho().catch((e) => toast(msgErro(e))); });
  };

  /* ================= Contas ================= */
  const authPage = (html) => { main.innerHTML = `<section class="auth-page" style="grid-template-columns:1fr"><div class="auth-box">${html}</div></section>`; bindPw(); };
  const destino = (q) => { const v = q.get('volta'); return v && /^[a-z-]+$/.test(v) ? '#/' + v : homeFor(); };
  const volta = (q) => q.get('volta') && /^[a-z-]+$/.test(q.get('volta')) ? '?volta=' + q.get('volta') : '';

  views.entrar = (a, q) => {
    if (me) { location.replace(destino(q)); return; }
    authPage(`<form class="auth-form" novalidate><h1>Entrar</h1><p class="sub">Para quem compra e para quem vende.</p>${q.get('confirmado') ? '<p class="notice">E-mail confirmado. Agora é só entrar.</p>' : ''}${field('le', 'E-mail', 'type="email" autocomplete="username"')}${pwField('lp', 'Senha', 'current-password')}
      <p class="form-error" aria-live="assertive"></p><button class="btn block" type="submit">Entrar</button><p class="auth-foot"><a href="#/recuperar">Esqueci minha senha</a><br>Ainda não tem conta? <a href="#/cadastro${volta(q)}">Cadastre-se</a></p></form>`);
    onSubmit($('form', main), async () => {
      const email = $('#le').value.trim(), password = $('#lp').value; if (!emailOk(email) || !password) return 'Digite seu e-mail e sua senha.';
      const d = await ok(sb.auth.signInWithPassword({ email, password })); await loadMe(d.session); location.hash = destino(q);
    });
  };
  views.cadastro = (a, q) => {
    if (me) { location.replace(destino(q)); return; }
    const vende = q.get('volta') === 'vender';
    authPage(`<form class="auth-form" novalidate><h1>Criar conta</h1><p class="sub">${vende ? 'Primeiro sua conta. Depois de confirmar o e-mail, você cria sua página de vendas.' : 'É fotógrafo? <a href="#/vender" style="color:var(--accent);font-weight:600">Crie sua página de vendas</a>.'}</p>
      ${field('cn', 'Nome completo', 'autocomplete="name"')}${field('ce', 'E-mail', 'type="email" autocomplete="email"')}${field('cp', 'Celular (WhatsApp)', 'inputmode="tel" autocomplete="tel" placeholder="(41) 99999-9999"')}${pwField('cs', 'Crie uma senha', 'new-password')}<p class="hint" style="margin-top:-.6rem">Mínimo de 8 caracteres, com letras e números.</p>
      <p class="form-error" aria-live="assertive"></p><button class="btn block" type="submit">Criar minha conta</button><p class="auth-foot">Já tem conta? <a href="#/entrar${volta(q)}">Entrar</a></p></form>`);
    $('#cp').oninput = (e) => { e.target.value = mask(e.target.value); };
    onSubmit($('form', main), async () => {
      const nome = $('#cn').value.trim(), email = $('#ce').value.trim().toLowerCase(), password = $('#cs').value;
      if (nome.split(' ').filter(Boolean).length < 2) return 'Digite seu nome e sobrenome.';
      if (!emailOk(email)) return 'Digite um e-mail válido.';
      if (senhaRuim(password)) return senhaRuim(password);
      const d = await ok(sb.auth.signUp({ email, password, options: { data: { nome, telefone: $('#cp').value }, emailRedirectTo: siteBase() } }));
      if (d.session) { await loadMe(d.session); location.hash = destino(q); return; }
      // Por segurança, o servidor não conta se o e-mail já existia: a mensagem cobre os dois casos.
      $('.auth-box').innerHTML = `<div class="auth-form"><h1>Confirme seu e-mail</h1><p>Enviamos uma mensagem para <b>${esc(email)}</b>. Clique no link dela para ativar a conta.</p><p class="muted">Não chegou? Olhe o spam. Se você já tinha conta com esse e-mail, use <a href="#/entrar">Entrar</a> ou <a href="#/recuperar">Esqueci minha senha</a>.</p></div>`;
    });
  };
  views.recuperar = () => {
    authPage(`<form class="auth-form" novalidate><h1>Recuperar senha</h1><p class="sub">Digite o e-mail da sua conta. Enviamos um link para você criar uma senha nova.</p>${field('re', 'E-mail', 'type="email" autocomplete="email"')}<p class="form-error" aria-live="assertive"></p><button class="btn block" type="submit">Enviar link</button><p class="auth-foot"><a href="#/entrar">Voltar para entrar</a></p></form>`);
    onSubmit($('form', main), async () => {
      const email = $('#re').value.trim(); if (!emailOk(email)) return 'Digite um e-mail válido.';
      await ok(sb.auth.resetPasswordForEmail(email, { redirectTo: siteBase() }));
      $('.auth-box').innerHTML = `<div class="auth-form"><h1>Olhe seu e-mail</h1><p>Se existir uma conta com <b>${esc(email)}</b>, o link para criar a nova senha chega em instantes.</p></div>`;
    });
  };
  const trocaSenha = (form, id) => onSubmit(form, async () => { const p = $(id).value; if (senhaRuim(p)) return senhaRuim(p); await ok(sb.auth.updateUser({ password: p })); toast('Senha alterada.'); location.hash = homeFor(); });
  views['nova-senha'] = () => {
    if (!me) { location.replace('#/recuperar'); return; }
    authPage(`<form class="auth-form" novalidate><h1>Crie uma nova senha</h1><p class="sub">${esc(me.email)}</p>${pwField('ns', 'Nova senha', 'new-password')}<p class="form-error" aria-live="assertive"></p><button class="btn block" type="submit">Salvar nova senha</button></form>`); trocaSenha($('form', main), '#ns');
  };
  async function sair() { await sb.auth.signOut({ scope: 'local' }); me = null; renderAuth(); location.hash = '#/'; toast('Você saiu da conta.'); }

  /* O banco só entrega o link do original a quem pagou. O link vale 2 minutos. */
  async function baixa(f) {
    const r = await ok(sb.storage.from('originais').createSignedUrl(f.arquivo, 120, { download: `${slug(f.titulo) || 'lens-hubb'}-foto-${f.numero}.jpg` }));
    const l = document.createElement('a'); l.href = r.signedUrl; l.download = ''; l.rel = 'noopener'; document.body.appendChild(l); l.click(); l.remove();
  }
  views.conta = async (a, q) => {
    if (!me) { location.replace('#/entrar?volta=conta'); return; }
    const aba = q.get('aba') || 'pedidos', vivo = atual(), ped = /^\d+$/.test(q.get('compra') || '') ? +q.get('compra') : 0, menu = [['pedidos', 'Meus pedidos'], ['dados', 'Meus dados'], ['senha', 'Alterar senha']]; let html, depois;
    if (aba === 'pedidos' && ped) {
      const c = await ok(sb.rpc('meu_pedido', { p_pedido: ped })); if (!vivo()) return; if (!c) return views.nada();
      html = `<p class="crumbs"><a href="#/conta">Meus pedidos</a> / Compra ${c.id}</p><h1>Compra ${c.id}</h1><p class="muted" style="margin:.4rem 0 1rem">${quando(c.pago_em)}, ${brl(c.total)}. Fotos de ${esc(c.marca)}.</p>
        ${c.fotos.length > 1 ? `<p style="margin-bottom:1rem"><button class="btn tudo">Baixar as ${c.fotos.length} fotos</button> <span class="hint">Se o navegador perguntar, permita vários downloads.</span></p>` : ''}
        <div class="grid">${c.fotos.map((f, i) => `<figure class="tile"><div class="frame" style="cursor:default"><img src="${previa(f.evento, f.id)}" alt="Foto ${f.numero}" loading="lazy" style="width:100%;height:100%;object-fit:cover"></div><figcaption class="meta"><span class="num">Foto ${f.numero}<br><small style="margin:0">${esc(f.titulo)}</small></span><button class="btn small" data-b="${i}">Baixar</button></figcaption></figure>`).join('')}</div>
        <p class="hint" style="margin-top:1rem">O arquivo baixado é o original, sem marca d'água. A compra fica guardada aqui para baixar de novo quando precisar.</p>`;
      depois = () => {
        $$('[data-b]').forEach((b) => agir(b, () => baixa(c.fotos[+b.dataset.b])));
        if ($('.tudo')) agir($('.tudo'), async () => { for (const f of c.fotos) { if (!vivo()) return; await baixa(f); await new Promise((r) => setTimeout(r, 900)); } toast('Downloads iniciados.'); });
      };
    } else if (aba === 'pedidos') { const ps = await ok(sb.from('pedidos').select('id,total,situacao,criado_em').eq('comprador_id', me.id).order('criado_em', { ascending: false })); if (!vivo()) return;
      html = `<h1>Meus pedidos</h1>${ps.map((p) => `<div class="order-row"><div><p class="t">Compra ${p.id}</p><p class="s">${quando(p.criado_em)}, ${brl(p.total)}</p></div><span style="display:flex;gap:.6rem;align-items:center;flex-wrap:wrap">${status(p.situacao === 'pago' ? 'ativo' : 'pendente', { pago: 'Paga', pendente: 'Aguardando pagamento', devolvido: 'Devolvida' }[p.situacao])}${p.situacao === 'pago' ? `<a class="btn small" href="#/conta?compra=${p.id}">Ver e baixar</a>` : ''}</span></div>`).join('') || empty('Você ainda não tem pedidos', 'Encontre seu evento e escolha suas fotos.', '<a class="btn" href="#/">Encontrar fotos</a>')}`;
    } else if (aba === 'dados') html = `<h1>Meus dados</h1><form class="box" novalidate>${field('dn', 'Nome completo', `value="${esc(me.nome)}"`)}${field('de', 'E-mail', `value="${esc(me.email)}" disabled`)}${field('dp', 'Celular (WhatsApp)', `value="${esc(me.telefone)}" inputmode="tel"`)}<p class="form-error" aria-live="assertive"></p><div><button class="btn" type="submit">Salvar alterações</button></div></form>`;
    else html = `<h1>Alterar senha</h1><form class="box" novalidate>${pwField('sn', 'Nova senha', 'new-password')}<p class="hint">Mínimo de 8 caracteres, com letras e números.</p><p class="form-error" aria-live="assertive"></p><div><button class="btn" type="submit">Alterar senha</button></div></form>`;
    main.innerHTML = `<div class="wrap"><section class="account"><nav class="side-menu" aria-label="Minha conta">${menu.map(([k, l]) => `<a href="#/conta?aba=${k}" ${k === aba ? 'aria-current="page"' : ''}>${l}</a>`).join('')}${me.papel === 'cliente' ? '<a href="#/vender">Vender minhas fotos</a>' : `<a href="${homeFor()}">Meu painel</a>`}<button class="sair">Sair</button></nav><div>${html}</div></section></div>`;
    bindPw(); $('.sair').onclick = sair; if (depois) depois();
    if (aba === 'senha') trocaSenha($('form', main), '#sn');
    if (aba === 'dados') { $('#dp').oninput = (e) => { e.target.value = mask(e.target.value); }; onSubmit($('form', main), async () => { const nome = $('#dn').value.trim(); if (nome.length < 3) return 'Digite seu nome.'; await ok(sb.from('perfis').update({ nome, telefone: $('#dp').value }).eq('id', me.id)); await refreshMe(); toast('Dados salvos.'); }); }
  };

  views.vender = () => {
    if (!me) { location.replace('#/cadastro?volta=vender'); return; }
    if (me.papel !== 'cliente') { location.replace(homeFor()); return; }
    authPage(`<form class="auth-form" novalidate><h1>Crie sua página de vendas</h1><p class="sub">Sua conta ${esc(me.email)} continua a mesma e passa a vender também.</p>${field('fm', 'Nome da sua marca', 'maxlength="60" placeholder="Ex.: Ana Prado Fotografia"', 'Aparece na sua página e na marca d\'água.')}${field('fe', 'Endereço da página', 'maxlength="50" autocapitalize="none"', '', 'end')}
      <div class="row2" style="grid-template-columns:2fr 1fr">${field('fc', 'Cidade', 'maxlength="80"')}${field('fu', 'Estado', 'maxlength="2" placeholder="PR"')}</div>
      <label class="check-line"><input type="checkbox" id="ft"> <span>As fotos que eu enviar são minhas ou tenho autorização para vender, e aceito as <a href="#/para-fotografos">regras para vender</a>.</span></label><p class="form-error" aria-live="assertive"></p><button class="btn block" type="submit">Criar minha página</button></form>`);
    $('.end').insertAdjacentHTML('beforeend', '<p class="hint url"></p>'); let mexeu = false;
    const mostra = () => { $('.url').textContent = `${siteBase()}#/fotografo/${slug($('#fe').value) || 'sua-marca'}`; };
    $('#fm').oninput = () => { if (!mexeu) $('#fe').value = slug($('#fm').value); mostra(); }; $('#fe').oninput = () => { mexeu = true; mostra(); }; $('#fe').onblur = () => { $('#fe').value = slug($('#fe').value); }; mostra();
    onSubmit($('form', main), async () => {
      const marca = $('#fm').value.trim(), end = slug($('#fe').value), cidade = $('#fc').value.trim(), uf = $('#fu').value.trim().toUpperCase();
      if (marca.length < 3) return 'Digite o nome da sua marca.'; if (end.length < 3) return 'Digite um endereço com 3 ou mais letras.';
      if (cidade.length < 2 || !/^[A-Z]{2}$/.test(uf)) return 'Digite a cidade e a sigla do estado, como PR.'; if (!$('#ft').checked) return 'Para criar a página, aceite as regras para vender.';
      await ok(sb.rpc('virar_fotografo', { p_marca: marca, p_endereco: end, p_cidade: cidade, p_uf: uf })); await refreshMe(); location.hash = '#/painel'; toast('Página criada! Já pode montar seu primeiro evento.');
    });
  };

  /* ================= Painéis ================= */
  const MENU = { fotografo: [['', 'Visão geral', 'home'], ['eventos', 'Meus eventos', 'cal'], ['vendas', 'Vendas', 'card'], ['pagina', 'Minha página', 'camera']], admin: [['', 'Visão geral', 'home'], ['fotografos', 'Fotógrafos', 'camera'], ['eventos', 'Eventos', 'cal'], ['vendas', 'Vendas', 'card'], ['comissao', 'Comissão', 'card']] };
  function shell(ativo, titulo, sub, html) {
    const adm = me.papel === 'admin', b = adm ? '#/admin' : '#/painel', f = me.fotografo; document.body.classList.add('admin-mode');
    main.innerHTML = `<div class="admin"><aside class="admin-side"><a class="logo" href="${b}"><img src="../assets/img/lenshubb-icone.svg" alt="" width="38" height="38"><span class="logo-text">Lens.<b>Hubb</b><small>${adm ? 'Administração' : 'Painel do fotógrafo'}</small></span></a>
      ${MENU[me.papel].map(([k, l, i]) => `<a href="${b}${k ? '/' + k : ''}" ${k === ativo ? 'aria-current="page"' : ''}>${ICON[i]}${l}</a>`).join('')}<span class="grow"></span><a href="#/">${ICON.site}Ver o site</a><button class="sair">${ICON.out}Sair</button></aside>
      <div class="admin-main"><div class="admin-top"><div><h1>${titulo}</h1>${sub ? `<p>${sub}</p>` : ''}</div><span class="admin-user"><span class="avatar">${esc(initials(f ? f.marca : me.nome))}</span>${esc(f ? f.marca : me.nome)}</span></div>
      ${f && f.situacao === 'pendente' ? '<div class="notice"><b>Sua página está em análise.</b> Você já pode criar eventos e enviar fotos. Eles aparecem para o público quando a Lens Hubb aprovar o cadastro.</div>' : f && f.situacao === 'bloqueado' ? '<div class="notice bad"><b>Sua página está bloqueada.</b> Seus eventos não aparecem no site. Fale com a equipe da Lens Hubb.</div>' : ''}${html}</div></div>`;
    $('.sair').onclick = sair; const s = $('.admin-side'), c = $('[aria-current]', s); if (c && s.scrollWidth > s.clientWidth) s.scrollLeft = c.offsetLeft - (s.clientWidth - c.offsetWidth) / 2;
  }
  /* Conta certa, tela errada: explica e oferece a troca, em vez de mandar a pessoa para outro painel sem avisar. */
  function contaErrada(papel) {
    const foto = papel === 'fotografo', aqui = foto ? 'administração' : 'fotógrafo';
    shell(null, foto ? 'Esta tela é do fotógrafo' : 'Esta tela é da administração', '', `<div class="panel"><p>Você está na conta de <b>${aqui}</b> (${esc(me.email)}). ${foto ? 'Editar eventos, enviar fotos e marcar números só funciona na conta do fotógrafo dono do evento.' : 'Entre com a conta de administrador para continuar.'}</p>
      <p style="display:flex;gap:.6rem;margin-top:1rem;flex-wrap:wrap"><button class="btn troca">Trocar de conta</button><a class="btn outline" href="${homeFor()}">Voltar ao meu painel</a></p></div>`);
    agir($('.troca'), async () => { await sb.auth.signOut({ scope: 'local' }); me = null; renderAuth(); location.hash = '#/entrar?volta=' + (foto ? 'painel' : 'admin'); });
  }
  const guarda = (papel) => {
    if (me && me.papel === papel) return true;
    if (me && me.papel !== 'cliente') { contaErrada(papel); return false; }
    location.replace(me ? (papel === 'fotografo' ? '#/vender' : homeFor()) : '#/entrar?volta=' + (papel === 'admin' ? 'admin' : 'painel')); return false;
  };
  const stats = (l) => `<div class="stats">${l.map(([a, b]) => `<div class="stat"><span>${a}</span><b>${b}</b></div>`).join('')}</div>`;
  const situacao = (e, f) => e.removido ? status('bloqueado', 'Removido pela Lens Hubb') : e.oculto ? status('', 'Oculto') : !e.capa ? status('pendente', 'Sem fotos') : f && f.situacao !== 'ativo' ? status('pendente', 'Aguardando aprovação') : e.tipo === 'privado' ? status('publicado', 'Privado, com senha') : status('publicado', 'Publicado');
  const agir = (b, fn) => { b.onclick = async () => { b.disabled = true; try { await fn(); } catch (e) { toast(msgErro(e)); } b.disabled = false; }; };
  const PAGOS = () => sb.from('pedidos').select('id,comprador_nome,comprador_email,fotografo_id,total,comissao,situacao,pago_em,criado_em').eq('situacao', 'pago').order('pago_em', { ascending: false }).limit(500);
  const soma = (l, k) => l.reduce((s, x) => s + x[k], 0);

  views.painel = async () => {
    if (!guarda('fotografo')) return; const vivo = atual(), [evs, ps] = await Promise.all([ok(sb.from('eventos').select(COLS_EV).eq('fotografo_id', me.id)), ok(PAGOS().eq('fotografo_id', me.id))]); if (!vivo()) return; const f = me.fotografo;
    const passos = [[true, 'Criar sua página'], [f.situacao === 'ativo', 'Ter o cadastro aprovado pela Lens Hubb'], [!!f.bio, 'Contar quem você é', '#/painel/pagina'], [evs.length > 0, 'Criar seu primeiro evento', '#/painel/novo'], [evs.some((e) => e.capa), 'Enviar as fotos', '#/painel/eventos']];
    shell('', `Olá, ${esc(firstName(me.nome) || (me.fotografo ? me.fotografo.marca : 'boas-vindas'))}`, 'Suas vendas e seus eventos.', `${stats([['Total vendido', brl(soma(ps, 'total'))], ['Sua parte', brl(soma(ps, 'total') - soma(ps, 'comissao'))], ['Vendas', ps.length], ['Eventos', evs.length]])}
      <div class="panel"><div class="panel-head"><h2>Primeiros passos</h2></div><ol class="steps-list" style="list-style:none;padding:0">${passos.map(([k, t, h]) => `<li style="display:flex;gap:.5rem">${status(k ? 'ativo' : 'pendente', k ? 'Feito' : 'A fazer')}${h && !k ? `<a href="${h}" style="color:var(--accent);font-weight:600">${t}</a>` : `<span>${t}</span>`}</li>`).join('')}</ol></div>`);
  };
  views['painel/eventos'] = async () => {
    if (!guarda('fotografo')) return; const vivo = atual(), evs = await ok(sb.from('eventos').select(COLS_EV).eq('fotografo_id', me.id).order('data', { ascending: false })); if (!vivo()) return;
    shell('eventos', 'Meus eventos', 'Crie eventos, envie as fotos e divulgue o link.', `<div class="panel"><div class="panel-head"><h2>${evs.length} ${evs.length === 1 ? 'evento' : 'eventos'}</h2><a class="btn" href="#/painel/novo">Criar evento</a></div>
      ${evs.length ? table(['Evento', 'Data', 'Preço', 'Situação', 'Ações'], evs.map((e) => [`<b>${esc(e.titulo)}</b><br><span class="hint">${local(e)}</span>`, dia(e.data), e.tipo === 'privado' ? '<span class="hint">Galeria</span>' : brl(e.preco), situacao(e, me.fotografo),
        `<span class="actions-cell"><a class="btn small" href="#/painel/fotos?id=${e.id}">Fotos</a><a class="btn small outline" href="#/painel/editar?id=${e.id}">Editar</a>${e.tipo === 'privado' ? `<a class="btn small outline" href="#/painel/galerias?id=${e.id}">Acessos e seleções</a>` : `<button class="btn small outline" data-l="${e.id}">Copiar link</button>`}<button class="btn small outline" data-h="${e.id}">${e.oculto ? 'Publicar' : 'Ocultar'}</button><button class="btn small outline" data-d="${e.id}">Excluir</button></span>`])) : empty('Nenhum evento ainda', 'Crie o primeiro e envie as fotos.')}</div>`);
    const por = (id) => evs.find((e) => e.id === id);
    $$('[data-l]').forEach((b) => b.onclick = () => share(`${siteBase()}#/evento/${b.dataset.l}`, por(b.dataset.l).titulo));
    $$('[data-h]').forEach((b) => agir(b, async () => { await ok(sb.from('eventos').update({ oculto: !por(b.dataset.h).oculto }).eq('id', b.dataset.h)); await views['painel/eventos'](); }));
    $$('[data-d]').forEach((b) => agir(b, async () => {
      const id = b.dataset.d; if (await ok(sb.rpc('evento_tem_venda', { p_evento: id }))) { toast('Este evento já tem vendas. Oculte em vez de excluir, para os clientes não perderem as fotos.'); return; }
      if (!confirm(`Excluir “${por(id).titulo}” e todas as fotos? Isso não pode ser desfeito.`)) return;
      for (;;) { const fs = await ok(sb.from('fotos').select('id').eq('evento_id', id).limit(100)); if (!fs.length) break; await apagaFotos(por(id), fs.map((x) => x.id)); }
      await ok(sb.from('eventos').delete().eq('id', id)); await views['painel/eventos'](); toast('Evento excluído.');
    }));
  };
  const balde = (ev) => ev.tipo === 'privado' ? 'galerias' : 'previas';
  async function apagaFotos(ev, ids) {
    await ok(sb.storage.from(balde(ev)).remove(ids.map((i) => `${ev.id}/${i}.jpg`))); await ok(sb.storage.from('originais').remove(ids.map((i) => `${me.id}/${ev.id}/${i}.jpg`)));
    await ok(sb.from('fotos').delete().in('id', ids));
  }
  views['painel/novo'] = () => formEvento(null);
  views['painel/editar'] = async (a, q) => { if (!guarda('fotografo')) return; const vivo = atual(), e = (await ok(sb.from('eventos').select(COLS_EV).eq('id', q.get('id')).eq('fotografo_id', me.id)))[0]; if (!vivo()) return; return e ? formEvento(e) : views.nada(); };
  function formEvento(e) {
    if (!guarda('fotografo')) return; const f = me.fotografo, priv = () => e ? e.tipo === 'privado' : $('#tp').checked, v = e || { titulo: '', categoria: 'Corrida', data: '', local: '', cidade: f.cidade, uf: f.uf, preco: f.preco, preco_pacote: f.preco_pacote };
    shell('eventos', e ? 'Editar evento' : 'Criar evento', e ? esc(e.titulo) : 'Depois de criar, você envia as fotos.', `<form class="panel" novalidate><div class="form-grid">${e ? '' : `<fieldset class="field full" style="border:0;padding:0;margin:0"><legend style="font-weight:600;margin-bottom:.4rem">Quem pode ver</legend><label class="check-line"><input type="radio" name="tp" checked> <span><b>Todo mundo.</b> As fotos ficam à venda no site, como em corridas, jogos e shows.</span></label><label class="check-line"><input type="radio" name="tp" id="tp"> <span><b>Só quem tem a senha.</b> Galeria privada para casamentos, formaturas e ensaios. O cliente escolhe as fotos e manda a lista para você.</span></label></fieldset>`}${field('et', 'Nome do evento', `maxlength="120" placeholder="Ex.: Corrida de Natal ou Casamento Helena e Rafael" value="${esc(v.titulo)}"`, '', 'full')}
      <div class="field"><label for="ek">Categoria</label><select id="ek" class="input">${CATEGORIAS.map((c) => `<option ${c === v.categoria ? 'selected' : ''}>${c}</option>`).join('')}</select></div>${field('ed', 'Data', `type="date" value="${v.data}"`)}${field('el', 'Local', `maxlength="120" placeholder="Ex.: Parque Barigui" value="${esc(v.local)}"`)}${field('ec', 'Cidade', `maxlength="80" value="${esc(v.cidade)}"`)}${field('eu', 'Estado', `maxlength="2" value="${esc(v.uf)}"`)}
      ${field('ep', 'Preço por foto (R$)', `type="number" min="1" step="0.1" value="${reais(v.preco)}"`, '', 'preco')}${field('ex', 'Valor máximo para 4 fotos ou mais (R$)', `type="number" min="1" step="0.1" value="${reais(v.preco_pacote)}"`, 'Quem leva 4 ou mais fotos deste evento paga no máximo este valor.', 'preco')}</div>
      <p class="form-error" aria-live="assertive" style="margin-top:1rem"></p><div style="display:flex;gap:.6rem;margin-top:.6rem;flex-wrap:wrap"><button class="btn" type="submit">${e ? 'Salvar alterações' : 'Criar e enviar fotos'}</button><a class="btn outline" href="#/painel/eventos">Cancelar</a></div></form>`);
    const mostraPreco = () => $$('.preco').forEach((x) => { x.hidden = priv(); }); $$('[name=tp]').forEach((r) => { r.onchange = () => { mostraPreco(); if (priv() && $('#ek').value === 'Corrida') $('#ek').value = 'Casamento'; }; }); mostraPreco();
    onSubmit($('form', main), async () => {
      const d = { titulo: $('#et').value.trim(), categoria: $('#ek').value, data: $('#ed').value, local: $('#el').value.trim(), cidade: $('#ec').value.trim(), uf: $('#eu').value.trim().toUpperCase(), preco: cents($('#ep').value), preco_pacote: cents($('#ex').value) };
      if (d.titulo.length < 4) return 'Digite o nome do evento.'; if (!d.data) return 'Escolha a data do evento.'; if (d.cidade.length < 2 || !/^[A-Z]{2}$/.test(d.uf)) return 'Digite a cidade e a sigla do estado.';
      if (!(d.preco >= 100 && d.preco <= 100000)) return 'O preço por foto precisa ficar entre R$ 1 e R$ 1.000.'; if (!(d.preco_pacote >= d.preco && d.preco_pacote <= 1000000)) return 'O valor para 4 ou mais precisa ser igual ou maior que o de uma foto.';
      if (e) { await ok(sb.from('eventos').update(d).eq('id', e.id)); toast('Alterações salvas.'); location.hash = '#/painel/eventos'; }
      else { const n = await ok(sb.from('eventos').insert({ ...d, tipo: priv() ? 'privado' : 'publico', fotografo_id: me.id }).select('id')); location.hash = '#/painel/fotos?id=' + n[0].id; }
    });
  }

  /* Prévia: no máximo 1000 px, com a marca d'água do fotógrafo já gravada na imagem. */
  async function fazPrevia(file) {
    const img = await createImageBitmap(file, { imageOrientation: 'from-image' }), s = Math.min(1, 1000 / Math.max(img.width, img.height)), w = Math.round(img.width * s), h = Math.round(img.height * s), c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0, w, h); img.close(); await document.fonts.ready;
    const marca = me.fotografo.marca, fs = Math.round(Math.max(w, h) / 24); x.textAlign = 'center'; x.textBaseline = 'middle';
    x.save(); x.translate(w / 2, h / 2); x.rotate(-0.42); x.font = `800 ${fs}px Montserrat, sans-serif`; x.fillStyle = 'rgba(255,255,255,.32)'; x.strokeStyle = 'rgba(0,0,0,.14)'; const R = Math.hypot(w, h) / 2, sx = fs * 7.5, sy = fs * 3;
    for (let r = 0, yy = -R; yy <= R; yy += sy, r++) for (let xx = -R - sx; xx <= R + sx; xx += sx) { const px = xx + (r % 2) * sx / 2; x.strokeText('Lens Hubb', px, yy); x.fillText('Lens Hubb', px, yy); } x.restore();
    x.font = `800 ${Math.round(Math.min(w / 9, w * 1.3 / marca.length))}px Montserrat, sans-serif`; x.fillStyle = 'rgba(255,255,255,.62)'; x.shadowColor = 'rgba(0,0,0,.4)'; x.shadowBlur = w / 90; x.fillText(marca, w / 2, h / 2);
    return new Promise((res, rej) => c.toBlob((b) => b ? res(b) : rej(new Error('previa')), 'image/jpeg', .74));
  }
  const ehJpeg = async (f) => { const b = new Uint8Array(await f.slice(0, 3).arrayBuffer()); return b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF; };
  /* As fotos sobem de três em três, mas cada uma pega o número na sua vez, para seguir a ordem dos arquivos. */
  async function enviaFoto(ev, file, naVez) {
    const op = { contentType: 'image/jpeg', cacheControl: '31536000' }, f = await naVez(async () => {
      if (!(await ehJpeg(file))) throw { code: 'P0001', message: 'não é JPG' }; if (file.size > 30 * 1048576) throw { code: 'P0001', message: 'passa de 30 MB' };
      return (await ok(sb.rpc('nova_foto', { p_evento: ev.id })))[0];
    });
    try {
      let pv; try { pv = await fazPrevia(file); } catch (e) { throw { code: 'P0001', message: 'arquivo com defeito' }; }
      await ok(sb.storage.from('originais').upload(`${me.id}/${ev.id}/${f.id}.jpg`, file, op)); await ok(sb.storage.from(balde(ev)).upload(`${ev.id}/${f.id}.jpg`, pv, op)); await ok(sb.rpc('foto_pronta', { p_foto: f.id })); }
    catch (e) { await apagaFotos(ev, [f.id]).catch(() => {}); throw e; }
  }
  let enviando = false; window.addEventListener('beforeunload', (e) => { if (enviando) e.preventDefault(); });
  views['painel/fotos'] = async (a, q) => {
    if (!guarda('fotografo')) return; const vivo = atual(), ev = (await ok(sb.from('eventos').select(COLS_EV).eq('id', q.get('id')).eq('fotografo_id', me.id)))[0]; if (!vivo()) return; if (!ev) return views.nada();
    const POR = 48, priv = ev.tipo === 'privado'; let pag = 0;
    shell('eventos', 'Fotos do evento', esc(ev.titulo), `<div class="panel"><div class="upload" role="button" tabindex="0"><b>Clique para escolher as fotos</b> ou arraste aqui<br><span class="hint">JPG de até 30 MB cada. A marca d'água entra sozinha, e o original fica guardado em área privada.</span></div><input type="file" accept="image/jpeg" multiple hidden>
        <div class="envio" aria-live="polite" style="margin-top:.8rem"></div></div>
      <div class="panel"><div class="panel-head"><h2 class="qt">Fotos</h2><span style="display:flex;gap:.5rem;flex-wrap:wrap">${priv ? `<a class="btn small" href="#/painel/galerias?id=${ev.id}">Criar acesso com senha</a>` : `<a class="btn small outline" href="#/evento/${ev.id}">Ver no site</a>`}</span></div><p class="hint" style="margin-bottom:.8rem">${priv ? 'Estas fotos só abrem com senha. Depois de enviar, crie o acesso do seu cliente.' : 'Embaixo de cada foto, escreva os números ou nomes de quem aparece, separados por vírgula. É assim que o participante se encontra. Salva sozinho ao sair do campo.'}</p>
        <div class="upload-previews"></div><p style="display:flex;gap:.5rem;justify-content:center;margin-top:1rem"><button class="btn small outline ant">Anteriores</button><button class="btn small outline prox">Próximas</button></p></div>`);
    async function lista() {
      const fs = await ok(sb.from('fotos').select('id,numero,pronta').eq('evento_id', ev.id).order('numero').range(pag * POR, pag * POR + POR)); if (!vivo()) return;
      const tem = fs.length > POR; fs.splice(POR); if (!fs.length && pag) { pag--; return lista(); }
      if (priv) await assina(sb, ev.id, fs); const ms = fs.length && !priv ? await ok(sb.from('marcacoes').select('foto_id,termo').in('foto_id', fs.map((f) => f.id))) : []; if (!vivo()) return;
      $('.ant').hidden = !pag; $('.prox').hidden = !tem; $('.qt').textContent = fs.length ? `Fotos ${fs[0].numero} a ${fs[fs.length - 1].numero}` : 'Nenhuma foto ainda';
      $('.upload-previews').innerHTML = fs.map((f) => `<div class="up-item">${f.pronta ? `<img src="${priv ? esc(f.url) : previa(ev.id, f.id)}" alt="Foto ${f.numero}" loading="lazy">` : '<div class="empty" style="padding:1rem">Envio incompleto</div>'}${priv ? `<span class="hint">Foto ${f.numero}</span>` : `<input class="input" data-t="${f.id}" aria-label="Números ou nomes na foto ${f.numero}" placeholder="Números ou nomes" value="${esc(ms.filter((m) => m.foto_id === f.id).map((m) => m.termo).join(', '))}">`}<button type="button" data-x="${f.id}" aria-label="Apagar foto ${f.numero}">×</button></div>`).join('');
      $$('[data-t]').forEach((i) => i.onchange = async () => { try { await ok(sb.rpc('marcar_foto', { p_foto: i.dataset.t, p_termos: i.value.split(/[,;]/).map((t) => t.trim()).filter(Boolean) })); toast('Marcação salva.'); } catch (e) { toast(msgErro(e)); } });
      $$('[data-x]').forEach((b) => agir(b, async () => { if (await ok(sb.rpc('foto_vendida', { p_foto: b.dataset.x }))) { toast('Esta foto já foi vendida e não pode ser apagada.'); return; } if (!confirm('Apagar esta foto? Isso não pode ser desfeito.')) return; await apagaFotos(ev, [b.dataset.x]); await lista(); }));
    }
    $('.ant').onclick = () => { pag--; lista().catch((e) => toast(msgErro(e))); }; $('.prox').onclick = () => { pag++; lista().catch((e) => toast(msgErro(e))); };
    const up = $('.upload'), inp = $('input[type=file]', main);
    async function envia(files) {
      const l = Array.from(files); if (!l.length) return; if (enviando) { toast('Espere o envio atual terminar.'); return; }
      enviando = true; let feitas = 0; const ruins = [], fila = l.sort((x, y) => x.name.localeCompare(y.name, 'pt-BR', { numeric: true })).slice(), box = $('.envio');
      const mostra = () => { if (box.isConnected) box.innerHTML = `<p>${enviando ? `Enviando ${Math.min(feitas + ruins.length + 1, l.length)} de ${l.length}. Não feche esta página.` : `${feitas} de ${l.length} ${feitas === 1 ? 'foto enviada' : 'fotos enviadas'}.`}</p><div class="pw-meter"><span style="width:${(feitas + ruins.length) / l.length * 100}%;background:var(--accent)"></span></div>${ruins.length ? `<p class="form-error" style="margin-top:.5rem">Não enviadas: ${ruins.map(esc).join('; ')}</p>` : ''}`; }; mostra();
      let cadeia = Promise.resolve(); const naVez = (fn) => { const p = cadeia.then(fn); cadeia = p.catch(() => {}); return p; };
      const braco = async () => { for (let f; (f = fila.shift());) { try { await enviaFoto(ev, f, naVez); feitas++; } catch (e) { ruins.push(`${f.name} (${msgErro(e)})`); } mostra(); } };
      await Promise.all([braco(), braco(), braco()]); enviando = false; mostra(); if (vivo()) await lista().catch((e) => toast(msgErro(e)));
    }
    up.onclick = () => inp.click(); up.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inp.click(); } }; inp.onchange = () => { envia(inp.files); inp.value = ''; };
    up.ondragover = (e) => { e.preventDefault(); up.classList.add('drag'); }; up.ondragleave = () => up.classList.remove('drag'); up.ondrop = (e) => { e.preventDefault(); up.classList.remove('drag'); envia(e.dataTransfer.files); };
    await lista();
  };
  /* "1-40, 55" vira a lista de números. Devolve null se algo não fizer sentido. */
  function numeros(t) {
    const r = new Set();
    for (const p of t.split(/[,;\s]+/).filter(Boolean)) { const m = p.match(/^(\d{1,5})(?:-(\d{1,5}))?$/); if (!m) return null; const a = +m[1], b = +(m[2] || m[1]); if (!a || b < a || b - a > 3000) return null; for (let i = a; i <= b; i++) r.add(i); }
    return r.size && r.size <= 3000 ? [...r] : null;
  }
  const faixas = (l) => { const r = []; l.forEach((n) => { const u = r[r.length - 1]; if (u && n === u[1] + 1) u[1] = n; else r.push([n, n]); }); return r.map(([a, b]) => a === b ? a : b === a + 1 ? `${a}, ${b}` : `${a} a ${b}`).join(', '); };
  views['painel/galerias'] = async (a, q) => {
    if (!guarda('fotografo')) return; const vivo = atual(), ev = (await ok(sb.from('eventos').select(COLS_EV).eq('id', q.get('id')).eq('fotografo_id', me.id)))[0]; if (!vivo()) return; if (!ev || ev.tipo !== 'privado') return views.nada();
    const gs = await ok(sb.rpc('galerias_do_evento', { p_evento: ev.id })); if (!vivo()) return;
    const link = (id) => `${siteBase()}#/galeria/${id}`, de = (id) => gs.find((g) => g.id === id), recarrega = () => views['painel/galerias'](a, q), noAr = !ev.oculto && !ev.removido && me.fotografo.situacao === 'ativo';
    shell('eventos', 'Acessos e seleções', esc(ev.titulo), `${noAr ? '' : `<div class="notice"><b>As senhas ainda não abrem a galeria.</b> ${ev.oculto ? 'O evento está oculto: publique em Meus eventos.' : ev.removido ? 'O evento foi removido pela Lens Hubb.' : 'Elas passam a valer quando sua página for aprovada.'}</div>`}
      <form class="panel novo" novalidate><div class="panel-head"><h2>Criar acesso</h2><a class="btn small outline" href="#/painel/fotos?id=${ev.id}">Fotos do evento</a></div><div class="form-grid">${field('gc', 'Nome do cliente', 'maxlength="120" autocomplete="off" placeholder="Ex.: Helena e Rafael"')}${field('gp', 'Senha', 'maxlength="60" autocomplete="off" autocapitalize="none"', 'Mínimo de 6 caracteres. Anote agora: depois ela não aparece mais.')}${field('gn', 'Fotos deste cliente (opcional)', 'autocomplete="off" placeholder="Ex.: 1-40, 55"', 'Deixe vazio para mostrar todas as fotos do evento, inclusive as que você enviar depois.', 'full')}</div>
        <p class="form-error" aria-live="assertive" style="margin-top:.8rem"></p><button class="btn" type="submit">Criar acesso</button></form>
      <div class="panel"><div class="panel-head"><h2>${gs.length} ${gs.length === 1 ? 'acesso' : 'acessos'}</h2></div>${gs.length ? table(['Cliente', 'Fotos', 'Seleções', 'Ações'], gs.map((g) => [`<b>${esc(g.cliente)}</b>`, g.todas ? `Todas (${g.fotos})` : g.fotos, g.selecoes.length,
        `<span class="actions-cell"><button class="btn small outline" data-l="${g.id}">Copiar link</button><button class="btn small outline" data-p="${g.id}">Trocar senha</button><button class="btn small outline" data-d="${g.id}">Excluir</button></span>`])) : empty('Nenhum acesso ainda', 'Crie o primeiro e mande o link e a senha para o cliente.')}</div>
      <div class="panel"><div class="panel-head"><h2>Seleções recebidas</h2></div>${gs.flatMap((g) => g.selecoes.map((s) => ({ g, s }))).sort((x, y) => y.s.id - x.s.id).map(({ g, s }) => `<div class="order-row"><div><p class="t">${esc(g.cliente)}, ${s.numeros.length} ${s.numeros.length === 1 ? 'foto' : 'fotos'}</p><p class="s">${quando(s.criado_em)}</p><p>Fotos ${faixas(s.numeros)}</p>${s.recado ? `<p style="white-space:pre-line;overflow-wrap:anywhere">“${esc(s.recado)}”</p>` : ''}</div><span style="display:flex;gap:.6rem;align-items:center;flex-wrap:wrap">${status(s.atendida ? 'ativo' : 'pendente', s.atendida ? 'Atendida' : 'Nova')}<button class="btn small outline" data-a="${s.id}|${s.atendida ? '' : '1'}">${s.atendida ? 'Reabrir' : 'Marcar como atendida'}</button></span></div>`).join('') || empty('Nenhuma seleção ainda', 'Quando o cliente escolher as fotos, a lista aparece aqui.')}</div>`);
    const entrega = (id, senha) => modal(`<h2>Mande para o cliente</h2><p class="muted">Copie agora: a senha não aparece de novo.</p><textarea class="input" readonly rows="4">Suas fotos estão prontas!\n${esc(link(id))}\nSenha: ${esc(senha)}</textarea>`);
    onSubmit($('.novo'), async () => {
      const cliente = $('#gc').value.trim(), senha = $('#gp').value.trim(), n = $('#gn').value.trim(); if (cliente.length < 2) return 'Digite o nome do cliente.'; if (senha.length < 6) return 'Use uma senha com 6 ou mais caracteres.';
      const l = n ? numeros(n) : null; if (n && !l) return 'Escreva os números das fotos assim: 1-40, 55.';
      const id = await ok(sb.rpc('criar_galeria', { p_evento: ev.id, p_cliente: cliente, p_senha: senha, p_numeros: l })); await recarrega(); entrega(id, senha);
    });
    $$('[data-l]').forEach((b) => b.onclick = () => share(link(b.dataset.l), `Galeria de ${de(b.dataset.l).cliente}`));
    $$('[data-p]').forEach((b) => agir(b, async () => { const s = prompt(`Nova senha para ${de(b.dataset.p).cliente} (6 ou mais caracteres). A senha antiga para de funcionar.`); if (s === null) return; await ok(sb.rpc('trocar_senha_galeria', { p_galeria: b.dataset.p, p_senha: s })); entrega(b.dataset.p, s.trim()); }));
    $$('[data-d]').forEach((b) => agir(b, async () => { if (!confirm(`Excluir o acesso de ${de(b.dataset.d).cliente}? O link para de funcionar e as seleções dele somem. As fotos continuam.`)) return; await ok(sb.from('galerias').delete().eq('id', b.dataset.d)); await recarrega(); toast('Acesso excluído.'); }));
    $$('[data-a]').forEach((b) => agir(b, async () => { const [id, v] = b.dataset.a.split('|'); await ok(sb.from('selecoes').update({ atendida: !!v }).eq('id', +id)); await recarrega(); }));
  };
  views['painel/vendas'] = async () => {
    if (!guarda('fotografo')) return; const vivo = atual(), ps = await ok(PAGOS().eq('fotografo_id', me.id)); if (!vivo()) return;
    shell('vendas', 'Vendas', 'Cada venda, com a comissão e a sua parte.', `<div class="notice">O pagamento pelo site ainda está sendo ligado. Quando estiver pronto, as vendas aparecem aqui.</div><div class="panel">${ps.length ? table(['Venda', 'Cliente', 'Valor', 'Comissão', 'Sua parte'], ps.map((p) => [`<b>${p.id}</b><br><span class="hint">${quando(p.pago_em)}</span>`, esc(p.comprador_nome), brl(p.total), brl(p.comissao), `<b>${brl(p.total - p.comissao)}</b>`])) : empty('Nenhuma venda ainda', 'Publique um evento e mande o link para os participantes.')}</div>`);
  };
  views['painel/pagina'] = () => {
    if (!guarda('fotografo')) return; const f = me.fotografo, url = `${siteBase()}#/fotografo/${f.endereco}`;
    shell('pagina', 'Minha página', 'O que o público vê sobre você.', `<div class="panel"><div class="panel-head"><h2>Seu link</h2><a class="btn small outline" href="#/fotografo/${esc(f.endereco)}">Ver minha página</a></div><div class="copy-line"><input class="input" readonly value="${esc(url)}" aria-label="Link da sua página"><button class="btn cp">Copiar</button></div></div>
      <form class="panel" novalidate><div class="form-grid">${field('pm', 'Nome da marca', `maxlength="60" value="${esc(f.marca)}"`, 'A marca d\'água das fotos já enviadas não muda.', 'full')}<div class="field full"><label for="pb">Apresentação</label><textarea id="pb" class="input" maxlength="160">${esc(f.bio)}</textarea></div>${field('pc', 'Cidade', `maxlength="80" value="${esc(f.cidade)}"`)}${field('pu', 'Estado', `maxlength="2" value="${esc(f.uf)}"`)}
      ${field('pp', 'Preço padrão por foto (R$)', `type="number" min="1" step="0.1" value="${reais(f.preco)}"`)}${field('px', 'Valor máximo para 4 ou mais (R$)', `type="number" min="1" step="0.1" value="${reais(f.preco_pacote)}"`)}</div><p class="form-error" aria-live="assertive" style="margin-top:.8rem"></p><button class="btn" type="submit">Salvar página</button></form>`);
    $('.cp').onclick = () => share(url, f.marca);
    onSubmit($('form', main), async () => {
      const d = { marca: $('#pm').value.trim(), bio: $('#pb').value.trim(), cidade: $('#pc').value.trim(), uf: $('#pu').value.trim().toUpperCase(), preco: cents($('#pp').value), preco_pacote: cents($('#px').value) };
      if (d.marca.length < 3 || d.cidade.length < 2 || !/^[A-Z]{2}$/.test(d.uf)) return 'Preencha a marca, a cidade e a sigla do estado.'; if (!(d.preco >= 100 && d.preco <= 100000 && d.preco_pacote >= d.preco && d.preco_pacote <= 1000000)) return 'Confira os preços.';
      await ok(sb.from('fotografos').update(d).eq('id', me.id)); await refreshMe(); toast('Página salva.');
    });
  };

  views.admin = async () => {
    if (!guarda('admin')) return; const vivo = atual(), [fs, ps] = await Promise.all([ok(sb.rpc('admin_fotografos')), ok(PAGOS())]); if (!vivo()) return; const esp = fs.filter((f) => f.situacao === 'pendente');
    shell('', `Olá, ${esc(firstName(me.nome) || (me.fotografo ? me.fotografo.marca : 'boas-vindas'))}`, 'Tudo o que acontece na plataforma.', `${stats([['Vendas no site', brl(fs.reduce((s, f) => s + +f.vendido, 0))], ['Comissão da Lens Hubb', brl(fs.reduce((s, f) => s + +f.comissao, 0))], ['Fotógrafos ativos', fs.filter((f) => f.situacao === 'ativo').length], ['Aguardando aprovação', esp.length]])}
      <div class="panel"><div class="panel-head"><h2>Fotógrafos para aprovar</h2><a class="btn small outline" href="#/admin/fotografos">Ver todos</a></div>${esp.map((f) => `<p style="padding:.4rem 0"><b>${esc(f.marca)}</b> <span class="hint">${esc(f.cidade)} – ${esc(f.uf)}, ${esc(f.email)}</span></p>`).join('') || '<p class="muted">Nenhum cadastro esperando.</p>'}</div>`);
  };
  views['admin/fotografos'] = async () => {
    if (!guarda('admin')) return; const vivo = atual(), fs = await ok(sb.rpc('admin_fotografos')); if (!vivo()) return; const o = { pendente: 0, ativo: 1, bloqueado: 2 }; fs.sort((a, b) => o[a.situacao] - o[b.situacao]);
    shell('fotografos', 'Fotógrafos', 'Aprove novos cadastros e acompanhe quanto cada um vende.', `<div class="panel">${fs.length ? table(['Fotógrafo', 'Contato', 'Eventos', 'Vendeu', 'Situação', 'Ações'], fs.map((f) => [`<b>${esc(f.marca)}</b><br><span class="hint">${f.nome ? esc(f.nome) + ', ' : ''}${esc(f.cidade)} – ${esc(f.uf)}</span>`, `${esc(f.email)}<br><span class="hint">${esc(f.telefone)}</span>`, f.eventos, brl(+f.vendido), status(f.situacao, { ativo: 'Ativo', pendente: 'Em análise', bloqueado: 'Bloqueado' }[f.situacao]),
      `<span class="actions-cell">${f.situacao === 'ativo' ? '' : `<button class="btn small" data-s="${f.id}|ativo">${f.situacao === 'pendente' ? 'Aprovar' : 'Desbloquear'}</button>`}<a class="btn small outline" href="#/fotografo/${esc(f.endereco)}">Ver página</a>${f.situacao === 'bloqueado' ? '' : `<button class="btn small outline" data-s="${f.id}|bloqueado">${f.situacao === 'pendente' ? 'Recusar' : 'Bloquear'}</button>`}</span>`])) : empty('Nenhum fotógrafo ainda', 'Os cadastros aparecem aqui para você aprovar.')}</div>`);
    $$('[data-s]').forEach((b) => agir(b, async () => { const [id, s] = b.dataset.s.split('|'); if (s === 'bloqueado' && !confirm('Bloquear este fotógrafo? Os eventos dele saem do ar até você desbloquear.')) return; await ok(sb.rpc('admin_situacao_fotografo', { p_fotografo: id, p_situacao: s })); await views['admin/fotografos'](); toast('Situação atualizada.'); }));
  };
  views['admin/eventos'] = async () => {
    if (!guarda('admin')) return; const vivo = atual(), [evs, fs] = await Promise.all([ok(sb.from('eventos').select(COLS_EV).order('data', { ascending: false }).limit(500)), ok(sb.rpc('admin_fotografos'))]); if (!vivo()) return; const por = Object.fromEntries(fs.map((f) => [f.id, f]));
    shell('eventos', 'Eventos', 'Todos os eventos dos fotógrafos. Remova do ar o que descumprir as regras. Nome, fotos e marcações são editados pelo próprio fotógrafo, na conta dele.', `<div class="panel">${evs.length ? table(['Evento', 'Fotógrafo', 'Data', 'Situação', 'Ações'], evs.map((e) => [`<b>${esc(e.titulo)}</b><br><span class="hint">${local(e)}</span>`, esc((por[e.fotografo_id] || {}).marca), dia(e.data), situacao(e, por[e.fotografo_id]), `<span class="actions-cell">${e.tipo === 'privado' ? '' : `<a class="btn small outline" href="#/evento/${e.id}">Ver</a>`}<button class="btn small outline" data-r="${e.id}|${e.removido ? '' : '1'}">${e.removido ? 'Devolver ao ar' : 'Remover do ar'}</button></span>`])) : empty('Nenhum evento ainda', 'Os eventos dos fotógrafos aparecem aqui.')}</div>`);
    $$('[data-r]').forEach((b) => agir(b, async () => { const [id, r] = b.dataset.r.split('|'); await ok(sb.rpc('admin_remover_evento', { p_evento: id, p_removido: !!r })); await views['admin/eventos'](); toast('Evento atualizado.'); }));
  };
  views['admin/vendas'] = async () => {
    if (!guarda('admin')) return; const vivo = atual(), [ps, fs] = await Promise.all([ok(PAGOS()), ok(sb.rpc('admin_fotografos'))]); if (!vivo()) return; const por = Object.fromEntries(fs.map((f) => [f.id, f.marca]));
    shell('vendas', 'Vendas', 'Compras pagas no site.', `<div class="notice">O pagamento pelo site ainda não está ligado.</div><div class="panel">${ps.length ? table(['Venda', 'Cliente', 'Fotógrafo', 'Valor', 'Comissão'], ps.map((p) => [`<b>${p.id}</b><br><span class="hint">${quando(p.pago_em)}</span>`, `${esc(p.comprador_nome)}<br><span class="hint">${esc(p.comprador_email)}</span>`, esc(por[p.fotografo_id]), brl(p.total), brl(p.comissao)])) : empty('Nenhuma venda ainda', 'As compras aparecem aqui quando o pagamento estiver ligado.')}</div>`);
  };
  views['admin/comissao'] = async () => {
    if (!guarda('admin')) return; const vivo = atual(), c = (await ok(sb.from('configuracoes').select('comissao_pct')))[0]; if (!vivo()) return;
    shell('comissao', 'Comissão', 'Quanto a Lens Hubb ganha em cada venda.', `<form class="panel" novalidate><div style="max-width:260px">${field('cr', 'Porcentagem por venda (%)', `type="number" min="0" max="50" step="0.5" value="${Number(c.comissao_pct)}"`)}</div><p class="hint" style="margin:.6rem 0">Vale para as próximas vendas. As antigas mantêm a comissão do dia da compra.</p><p class="form-error" aria-live="assertive"></p><button class="btn" type="submit">Salvar comissão</button></form>`);
    onSubmit($('form', main), async () => { const v = parseFloat($('#cr').value); if (!(v >= 0 && v <= 50)) return 'Digite um número de 0 a 50.'; await ok(sb.from('configuracoes').update({ comissao_pct: v }).eq('id', 1)); toast('Comissão salva.'); });
  };
  views.nada = () => { main.innerHTML = `<div class="wrap">${empty('Página não encontrada', 'O link pode estar incompleto, ou o conteúdo saiu do ar.', '<a class="btn" href="#/">Ir para o início</a>')}</div>`; };

  /* ================= Rotas ================= */
  async function rota() {
    const raw = location.hash.replace(/^#/, '') || '/'; if (!raw.startsWith('/')) return;
    const [path, qs] = raw.split('?'), p = path.split('/').filter(Boolean), painel = p[0] === 'painel' || p[0] === 'admin';
    const nome = painel ? p.join('/') : p[0] || '', vista = Object.prototype.hasOwnProperty.call(views, nome) && nome !== 'nada' ? views[nome] : views.nada, v = ++vez;
    $$('.lightbox, .modal-back').forEach((e) => e.remove()); document.body.classList.remove('admin-mode'); main.innerHTML = '<div class="wrap"><p class="muted" style="padding:4rem 0;text-align:center">Carregando…</p></div>';
    const nav = { '': '', evento: '', fotografo: 'fotografos' }[nome]; $$('.main-nav a').forEach((a) => a.toggleAttribute('aria-current', false)); const at = $(`.main-nav a[data-nav="${nav === undefined ? nome : nav}"]`); if (at) at.setAttribute('aria-current', 'page');
    window.scrollTo({ top: 0, behavior: 'instant' });
    try { await vista(painel ? [] : p.slice(1), new URLSearchParams(qs || '')); }
    catch (e) { if (v !== vez) return; main.innerHTML = `<div class="wrap">${empty('Não deu para abrir esta página', esc(msgErro(e)), '<button class="btn de-novo">Tentar de novo</button>')}</div>`; $('.de-novo').onclick = rota; }
    if (v === vez) { const h = $('h1', main); document.title = nome === '' ? 'Lens Hubb: encontre e venda fotos de eventos' : `${h ? h.textContent : 'Lens Hubb'} | Lens Hubb`; }
  }

  (async () => {
    const chegada = new URLSearchParams(location.hash.replace(/^#/, '')), tipo = chegada.get('type'), falha = chegada.get('error_description');   // links que vêm por e-mail
    badge(); renderAuth(); window.addEventListener('hashchange', rota); window.addEventListener('storage', (e) => { if (e.key === 'lenshubb-carrinho') badge(); });
    try { await loadMe((await sb.auth.getSession()).data.session); } catch (e) { toast(msgErro(e)); }
    sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_OUT' && me) { me = null; renderAuth(); if (/^#\/(painel|admin|conta)/.test(location.hash)) location.hash = '#/entrar'; } });
    if (falha || tipo) {
      history.replaceState(null, '', siteBase() + (falha ? '#/entrar' : tipo === 'recovery' ? '#/nova-senha' : me ? homeFor() : '#/entrar?confirmado=1'));
      if (falha) toast('Este link venceu ou já foi usado. Peça um novo.'); else if (tipo === 'signup') toast('E-mail confirmado. Bem-vindo à Lens Hubb!');
    }
    rota();
  })();
})();
