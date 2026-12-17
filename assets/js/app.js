/* Lens Hubb — site de demonstração.
   Tudo o que seria do servidor (contas, pedidos, pagamentos) é simulado no navegador com localStorage.
   Na versão real, essas partes vão para um serviço como o Supabase (contas e banco) e o Mercado Pago (pagamentos). */
(function () {
  'use strict';

  /* ================= Utilidades ================= */
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const main = $('#main');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const brl = (v) => (v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const listNums = (arr) => arr.slice().sort((a, b) => a - b).join(', ');
  const firstName = (n) => String(n).split(' ')[0];
  const initials = (n) => String(n).split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  const slug = (s) => norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);
  const WEEK = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const MON = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  function fmtEventDate(iso) { const d = new Date(iso + 'T12:00:00'); return `${String(d.getDate()).padStart(2, '0')} ${MON[d.getMonth()]} ${d.getFullYear()} (${WEEK[d.getDay()]})`; }
  const fmtDateTime = (iso) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const fmtDay = (iso) => new Date(iso).toLocaleDateString('pt-BR');
  const siteBase = () => /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? 'https://leandrormctba-volvo.github.io/lens-hubb/' : location.href.split('#')[0].split('?')[0];

  const store = {
    get(k, d) { try { const v = localStorage.getItem('lenshubb_' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { localStorage.setItem('lenshubb_' + k, JSON.stringify(v)); }
  };
  const session = {
    get(k) { try { return JSON.parse(sessionStorage.getItem('lenshubb_' + k)); } catch (e) { return null; } },
    set(k, v) { sessionStorage.setItem('lenshubb_' + k, JSON.stringify(v)); }
  };
  let toastTimer;
  function toast(msg) { const t = $('.toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 3000); }
  function nextId(prefix, base) { const n = store.get('seq_' + prefix, base) + 1; store.set('seq_' + prefix, n); return `${prefix}-${n}`; }

  const ICON = {
    pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="9.5" r="2.5" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
    cal: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3.5 10h17M8 3v4M16 3v4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" stroke-width="1.9"/></svg>',
    search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="m20 20-3.5-3.5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
    home: '<svg viewBox="0 0 24 24"><path d="M4 11 12 4l8 7v9h-5v-6H9v6H4z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
    events: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="9" cy="10" r="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="m3 17 5-4 4 3 3-2 6 4" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
    orders: '<svg viewBox="0 0 24 24"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9 8h6M9 12h6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    users: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c1.8.7 3 2.6 3.5 5.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    key: '<svg viewBox="0 0 24 24"><circle cx="8" cy="14" r="4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="m11 11 9-9M16 6l3 3M14 8l2 2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    card: '<svg viewBox="0 0 24 24"><rect x="2.5" y="5" width="19" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M2.5 10h19M6 15h4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    shield: '<svg viewBox="0 0 24 24"><path d="M12 3 4.5 6v5.5c0 4.5 3.2 8 7.5 9.5 4.3-1.5 7.5-5 7.5-9.5V6z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
    out: '<svg viewBox="0 0 24 24"><path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    site: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3.5 12h17M12 3.5c2.5 2.5 2.5 14.5 0 17M12 3.5c-2.5 2.5-2.5 14.5 0 17" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
    camera: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8h4l1.6-2.5h6.8L17 8h4v11H3z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><circle cx="12" cy="13" r="3.4" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
    google: '<svg viewBox="0 0 24 24"><path fill="#4285F4" d="M22.5 12.3c0-.8-.1-1.5-.2-2.3H12v4.3h5.9a5 5 0 0 1-2.2 3.3v2.7h3.6c2-1.9 3.2-4.7 3.2-8z"/><path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.7c-1 .7-2.2 1.1-3.7 1.1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.8A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.8 14.2a6.6 6.6 0 0 1 0-4.3V7.1H2.1a11 11 0 0 0 0 9.9z"/><path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2A11 11 0 0 0 2.1 7.1l3.7 2.8C6.7 7.3 9.1 5.4 12 5.4z"/></svg>'
  };

  /* ================= "Banco de dados" de demonstração ================= */
  async function hashPassword(pass, salt) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + pass));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  const newSalt = () => Array.from(crypto.getRandomValues(new Uint8Array(12))).map((b) => b.toString(16).padStart(2, '0')).join('');
  async function makeUser(data, password) {
    const salt = newSalt();
    return { id: 'u-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: data.name, email: data.email.toLowerCase(),
      phone: data.phone || '', role: data.role || 'cliente', createdAt: new Date().toISOString(), ...(data.extra || {}), salt, passHash: await hashPassword(password, salt) };
  }
  function seedOrders() {
    const when = (days, hour) => { const d = new Date(); d.setDate(d.getDate() - days); d.setHours(days ? hour : Math.min(hour, d.getHours()), days ? 12 : 0, 0, 0); return d.toISOString(); };
    const sales = SEED_SALES.map(([id, person, userId, days, hour, payment, its]) => {
      const items = its.map(([evId, nums]) => { const ev = BASE_EVENTS.find((e) => e.id === evId);
        return { ev: evId, title: ev.title, owner: ev.owner, nums, total: packTotal(ev, nums.length), rate: 10 }; });
      return { id, type: 'venda', userId, person, email: userId ? 'joao@exemplo.com' : norm(firstName(person)) + '@exemplo.com', event: items.map((i) => i.title).join(' e '), items,
        photos: items.flatMap((i) => i.nums), total: items.reduce((t, i) => t + i.total, 0), payment, date: when(days, hour), status: 'pago' };
    });
    const picks = SEED_PICKS.map(([id, person, personId, evId, photos, message, days, hour, status]) => { const ev = BASE_EVENTS.find((e) => e.id === evId);
      return { id, type: 'selecao', person, personId, userId: null, event: ev.title, eventId: evId, owner: ev.owner, photos, message, date: when(days, hour), status }; });
    return sales.concat(picks).sort((a, b) => b.date.localeCompare(a.date));
  }
  async function initDB() {
    if (!store.get('users')) {
      const users = [];
      for (const u of SEED_USERS) {
        const salt = newSalt();
        const { demoPassword, ...data } = u;
        users.push({ ...data, salt, passHash: await hashPassword(demoPassword, salt) });
      }
      store.set('users', users);
    }
    if (!store.get('settings')) store.set('settings', { commission: 10, mpConnected: false });
    if (!store.get('orders')) store.set('orders', seedOrders());
    if (!store.get('people')) store.set('people', BASE_PEOPLE);
  }
  const getUsers = () => store.get('users', []);
  const setUsers = (u) => { store.set('users', u); eventCache = null; };
  const getOrders = () => store.get('orders', []);
  function addOrder(o) { const all = getOrders(); all.unshift(o); store.set('orders', all); return o; }
  const getPeople = () => store.get('people', []);
  const settings = () => store.get('settings', {});

  function currentUser() { const s = store.get('session', null); return s ? getUsers().find((u) => u.id === s.userId) || null : null; }
  function setSession(u) { if (u) store.set('session', { userId: u.id, at: Date.now() }); else localStorage.removeItem('lenshubb_session'); renderAuthSlot(); }
  async function checkLogin(email, pass) {
    const u = getUsers().find((x) => x.email === String(email).trim().toLowerCase());
    if (!u) return null;
    return (await hashPassword(pass, u.salt)) === u.passHash ? u : null;
  }
  const photographers = () => getUsers().filter((u) => u.role === 'fotografo');
  const ownerOf = (ev) => getUsers().find((u) => u.id === ev.owner) || null;
  const commission = () => Number(settings().commission) || 0;
  /* Cada venda pode ter fotos de vários fotógrafos: aqui ela é separada por dono. */
  const linesOf = (o, owner) => (o.items || []).filter((i) => !owner || i.owner === owner);
  function money(list, owner) {
    let gross = 0, fee = 0;
    list.filter((o) => o.type === 'venda').forEach((o) => linesOf(o, owner).forEach((i) => { gross += i.total; fee += i.total * i.rate / 100; }));
    return { gross, fee, net: gross - fee };
  }
  const packTotal = (ev, n) => n >= 4 ? Math.min(n * ev.price, ev.packPrice) : n * ev.price;
  const admins = () => getUsers().filter((u) => u.role === 'admin');

  /* Eventos: os de exemplo + os criados pelos fotógrafos */
  let eventCache = null;
  function parseTags(txt) {
    return String(txt || '').split(/[,;]/).map((t) => t.trim()).filter(Boolean).map((t) => /^\d+$/.test(t) ? { bib: t, name: '' } : { bib: '', name: t });
  }
  function allEvents() {
    if (eventCache) return eventCache;
    const hidden = store.get('hidden', []), removed = store.get('removed', []), edits = store.get('eventEdits', {}), users = getUsers();
    const list = BASE_EVENTS.map((e) => {
      const ev = Object.assign({ custom: false }, e, { cover: PHOTOS[e.pool][0] }, edits[e.id]);
      if (e.type === 'publico') Object.assign(ev, buildPublic(e.seed, e.count, PHOTOS[e.pool]));
      return ev;
    }).concat(store.get('customEvents', []).map((e) => Object.assign({ custom: true }, e, {
      photos: (e.photosData || []).map((src, i) => ({ n: i + 1, src, runners: parseTags((e.tags || [])[i]) })), runners: (e.tags || []).flatMap(parseTags)
    })));
    list.forEach((e) => {
      const ph = users.find((u) => u.id === e.owner);
      e.hidden = hidden.includes(e.id); e.removed = removed.includes(e.id); e.ownerName = ph ? ph.brand : ''; e.ownerSlug = ph ? ph.slug : '';
      e.visible = !e.hidden && !e.removed && !!ph && ph.status === 'ativo';
      (e.photos || []).forEach((p) => { p.by = e.ownerName; });
    });
    list.sort((x, y) => y.date.localeCompare(x.date));
    eventCache = list; return list;
  }
  const canSee = (ev) => { const u = currentUser(); return ev.visible || (u && (u.role === 'admin' || u.id === ev.owner)); };
  const invalidateEvents = () => { eventCache = null; };
  const eventById = (id) => allEvents().find((e) => e.id === id);
  function coverUrl(ev, w, h) { if (ev.custom) return (ev.photosData && ev.photosData[0]) || ''; return photoUrl(ev.cover, w, h); }
  function personPhotos(p) {
    const by = (eventById(p.event) || {}).ownerName;
    if (String(p.pool).startsWith('custom:')) { const ev = eventById(p.pool.slice(7)); return ev ? ev.photos : []; }
    const ids = p.pool === 'partyPortrait' ? PHOTOS.party.concat(PHOTOS.portrait) : PHOTOS[p.pool] || PHOTOS.party;
    return buildGallery(ids, p.count || 20, p.offset || 0).map((x) => Object.assign(x, { by }));
  }

  /* ================= Busca tolerante a acentos e erros ================= */
  function lev(a, b) {
    const m = a.length, n = b.length, d = [];
    for (let i = 0; i <= m; i++) d[i] = [i];
    for (let j = 0; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[m][n];
  }
  function tokenScore(q, words) {
    let best = 0;
    for (const w of words) {
      let s = 0;
      if (w === q) s = 5; else if (w.startsWith(q)) s = 4; else if (q.length >= 3 && w.includes(q)) s = 2.5;
      else if (q.length >= 3) {
        const allowed = q.length <= 4 ? 1 : 2;
        const dist = Math.min(lev(q, w), lev(q, w.slice(0, q.length)), lev(q, w.slice(0, q.length + 1)));
        if (dist <= allowed) s = 2 - dist * 0.4;
      }
      if (s > best) best = s;
    }
    return best;
  }
  function fuzzyScore(query, text) {
    const qs = norm(query).split(/\s+/).filter(Boolean);
    if (!qs.length) return 1;
    const words = norm(text).split(/[^a-z0-9]+/).filter(Boolean);
    let total = 0;
    for (const q of qs) { const s = tokenScore(q, words); if (!s) return 0; total += s; }
    return total;
  }

  /* ================= Foto com marca d'água ================= */
  const imgCache = new Map();
  function loadImg(url) {
    if (!imgCache.has(url)) imgCache.set(url, new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; }));
    return imgCache.get(url);
  }
  const fontsReady = document.fonts ? document.fonts.ready : Promise.resolve();
  function drawCover(ctx, img, w, h) {
    const s = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const dw = img.naturalWidth * s, dh = img.naturalHeight * s;
    ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
  }
  async function paintPhoto(canvas, photo, size, clean) {
    const [w, h] = size === 'large' ? [1080, 720] : size === 'mini' ? [240, 160] : [480, 320];
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#181B22'; ctx.fillRect(0, 0, w, h);
    try {
      const img = await loadImg(photo.src || photoUrl(photo.id, w, h, photo.variant));
      await fontsReady; drawCover(ctx, img, w, h);
    } catch (e) {
      ctx.fillStyle = '#A0A7B4'; ctx.font = `${w / 26}px sans-serif`; ctx.textAlign = 'center'; ctx.fillText('Foto indisponível sem internet', w / 2, h / 2);
    }
    if (clean) return;
    ctx.save(); ctx.translate(w / 2, h / 2); ctx.rotate(-0.42);
    const fs = Math.round(w / 19);
    ctx.font = `800 ${fs}px Montserrat, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255,255,255,0.30)'; ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = Math.max(1, w / 900);
    const sx = fs * 7.5, sy = fs * 3;
    for (let y = -h; y <= h; y += sy) {
      const shift = (Math.round(y / sy) % 2) * sx / 2;
      for (let x = -w * 1.2; x <= w * 1.2; x += sx) { ctx.strokeText('Lens Hubb', x + shift, y); ctx.fillText('Lens Hubb', x + shift, y); }
    }
    ctx.restore();
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `800 ${Math.round(w / 10)}px Montserrat, sans-serif`;
    ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.shadowColor = 'rgba(0,0,0,0.3)'; ctx.shadowBlur = w / 110;
    const mark = photo.by || 'Lens Hubb';
    ctx.font = `800 ${Math.round(Math.min(w / 10, w * 1.35 / mark.length))}px Montserrat, sans-serif`;
    ctx.fillText(mark, w / 2, h / 2);
    ctx.font = `600 ${Math.round(w / 40)}px Montserrat, sans-serif`;
    ctx.fillText(`prévia protegida — foto ${photo.n}`, w / 2, h / 2 + w / 13);
    ctx.restore();
  }
  let io;
  function lazyPaint(root, getPhoto) {
    if (io) io.disconnect();
    io = new IntersectionObserver((entries) => entries.forEach((en) => {
      if (!en.isIntersecting) return; io.unobserve(en.target);
      paintPhoto(en.target, getPhoto(en.target), en.target.dataset.size || 'thumb');
    }), { rootMargin: '300px' });
    $$('canvas[data-n]', root).forEach((c) => io.observe(c));
  }
  document.addEventListener('contextmenu', (e) => { if (e.target.closest('.protected')) { e.preventDefault(); toast('As fotos são protegidas. Compre ou escolha as suas para receber o original.'); } });
  document.addEventListener('dragstart', (e) => { if (e.target.closest('.protected')) e.preventDefault(); });
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && ['s', 'p'].includes(e.key.toLowerCase()) && $('.protected')) { e.preventDefault(); toast('Salvar e imprimir estão desativados nas galerias.'); }
  });

  /* ================= Carrinho ================= */
  const getCart = () => store.get('cart', []);
  function setCart(c) { store.set('cart', c); updateCartBadge(); }
  const inCart = (ev, n) => getCart().some((i) => i.ev === ev && i.n === n);
  function toggleCart(ev, n) { let c = getCart(); if (inCart(ev, n)) c = c.filter((i) => !(i.ev === ev && i.n === n)); else c.push({ ev, n }); setCart(c); return inCart(ev, n); }
  function updateCartBadge() { const n = getCart().length, b = $('.cart-count'); b.textContent = n; b.hidden = n === 0; }
  function cartTotals() {
    const groups = {};
    getCart().forEach((i) => { const e0 = eventById(i.ev); if (e0 && e0.visible && e0.photos.some((x) => x.n === i.n)) (groups[i.ev] = groups[i.ev] || []).push(i.n); });
    let subtotal = 0, total = 0; const lines = [];
    Object.keys(groups).forEach((id) => {
      const ev = eventById(id), count = groups[id].length, full = count * ev.price;
      const pack = packTotal(ev, count);
      subtotal += full; total += pack; lines.push({ ev, nums: groups[id], full, pack });
    });
    return { lines, subtotal, total, discount: subtotal - total };
  }

  /* ================= Componentes ================= */
  const homeFor = (u) => u.role === 'admin' ? '#/admin' : u.role === 'fotografo' ? '#/painel' : '#/conta';
  function renderAuthSlot() {
    const u = currentUser(), slot = $('.auth-slot');
    if (!u) { slot.innerHTML = `<a class="text" href="#/entrar">Entrar</a><a class="btn small" href="#/cadastro">Cadastre-se</a>`; return; }
    slot.innerHTML = `<a class="user-chip" href="${homeFor(u)}"><span class="avatar">${esc(initials(u.name))}</span><span class="nm">${u.role === 'cliente' ? esc(firstName(u.name)) : 'Meu painel'}</span></a>`;
  }
  function eventCard(ev) {
    return `<a class="card" href="#/evento/${ev.id}">
      <div class="cover"><img src="${coverUrl(ev, 480, 360)}" alt="" loading="lazy">
        ${ev.type === 'privado' ? `<span class="tag">${ICON.lock} Galeria privada</span>` : `<span class="tag sale">A partir de ${brl(ev.price)}</span>`}</div>
      <div class="body"><h2>${esc(ev.title)}</h2>
        <span class="meta-line">${ICON.pin}<span>${esc(ev.place)} · ${esc(ev.city)} – ${esc(ev.uf)}</span></span>
        <span class="meta-line">${ICON.cal}<span>${fmtEventDate(ev.date)}</span></span>
        <span class="meta-line">${ICON.camera}<span>${esc(ev.ownerName)}</span></span></div></a>`;
  }
  function tile(photo, opts) {
    return `<figure class="tile${opts.selected ? ' selected' : ''}" data-n="${photo.n}">
      <div class="frame protected" data-open="${photo.n}" role="button" tabindex="0" aria-label="Ampliar foto ${photo.n}">
        <canvas data-n="${photo.n}" width="480" height="320" aria-hidden="true"></canvas><div class="shield"></div></div>
      ${opts.badge ? `<span class="badge">${opts.badge}</span>` : ''}
      <figcaption class="meta">${opts.meta}</figcaption></figure>`;
  }
  function lightbox(photos, startN, opts) {
    let idx = Math.max(0, photos.findIndex((p) => p.n === startN));
    const lb = document.createElement('div');
    lb.className = 'lightbox'; lb.setAttribute('role', 'dialog'); lb.setAttribute('aria-modal', 'true'); lb.setAttribute('aria-label', 'Foto ampliada');
    lb.innerHTML = `<div class="lightbox-inner protected"><canvas aria-hidden="true"></canvas><div class="shield"></div>
        <button class="lb-nav lb-prev" aria-label="Foto anterior">‹</button><button class="lb-nav lb-next" aria-label="Próxima foto">›</button></div>
      <div class="lightbox-bar"><span class="num"></span><span style="display:flex;gap:.5rem;flex-wrap:wrap"><button class="btn small lb-act"></button><button class="btn small outline lb-close">Fechar</button></span></div>`;
    document.body.appendChild(lb);
    const cv = $('canvas', lb), act = $('.lb-act', lb);
    const show = () => { const p = photos[idx]; $('.num', lb).textContent = `Foto ${p.n}`; paintPhoto(cv, p, 'large'); act.textContent = opts.label(p); };
    const go = (d) => { idx = (idx + d + photos.length) % photos.length; show(); };
    function close() { lb.remove(); document.removeEventListener('keydown', key); if (opts.onClose) opts.onClose(); }
    function key(e) { if (e.key === 'Escape') close(); if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); }
    $('.lb-prev', lb).onclick = () => go(-1); $('.lb-next', lb).onclick = () => go(1); $('.lb-close', lb).onclick = close;
    lb.addEventListener('click', (e) => { if (e.target === lb) close(); });
    act.onclick = () => { opts.action(photos[idx]); act.textContent = opts.label(photos[idx]); };
    document.addEventListener('keydown', key); show(); $('.lb-close', lb).focus();
  }
  function modal(html) {
    const m = document.createElement('div'); m.className = 'modal-back';
    m.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${html}<div><button class="btn small outline m-close">Fechar</button></div></div>`;
    document.body.appendChild(m);
    const close = () => { m.remove(); document.removeEventListener('keydown', k); };
    const k = (e) => { if (e.key === 'Escape') close(); };
    m.addEventListener('click', (e) => { if (e.target === m || e.target.classList.contains('m-close')) close(); });
    document.addEventListener('keydown', k); $('.m-close', m).focus();
    return m;
  }
  function bindPwToggle(root) {
    $$('.pw-wrap', root).forEach((w) => { const i = $('input', w), b = $('button', w);
      b.onclick = () => { const s = i.type === 'password'; i.type = s ? 'text' : 'password'; b.textContent = s ? 'Ocultar' : 'Mostrar'; }; });
  }
  const pwField = (id, label, auto, extra) => `<div class="field"><label for="${id}">${label}</label><div class="pw-wrap"><input id="${id}" class="input" type="password" autocomplete="${auto}" ${extra || ''}><button type="button">Mostrar</button></div></div>`;
  function passwordProblem(p) {
    if (p.length < 8) return 'A senha precisa ter pelo menos 8 caracteres.';
    if (!/[a-zA-Z]/.test(p) || !/\d/.test(p)) return 'Use letras e números na senha.';
    return '';
  }
  function bindMeter(input, meter) {
    input.addEventListener('input', () => {
      const p = input.value; let s = 0;
      if (p.length >= 8) s++; if (/[a-z]/.test(p) && /[A-Z]/.test(p)) s++; if (/\d/.test(p)) s++; if (/[^a-zA-Z0-9]/.test(p) || p.length >= 12) s++;
      const bar = $('span', meter); bar.style.width = (s * 25) + '%';
      bar.style.background = s <= 1 ? 'var(--danger)' : s === 2 ? '#F79009' : 'var(--ok)';
    });
  }
  const maskPhone = (v) => { const d = v.replace(/\D/g, '').slice(0, 11); if (d.length <= 2) return d; if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2)}`; return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`; };
  const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

  /* ================= Telas do site ================= */
  const views = {};
  const filters = { q: '', date: '', city: '', cat: '', page: 1 };
  const PER_PAGE = 12;

  views.home = function (params, query) {
    if (query.get('q') !== null) filters.q = query.get('q');
    const evs = allEvents().filter((e) => e.visible);
    const cities = [...new Set(evs.map((e) => e.city))].sort();
    const cats = CATEGORIES.filter((c) => evs.some((e) => e.category === c));
    main.innerHTML = `
      <section class="finder-hero"><div class="wrap hero-in"><div>
        <h1>Você estava lá. Sua foto está aqui.</h1>
        <p class="lead">Busque o evento, encontre você pelo número, pelo nome ou por uma selfie e baixe em alta resolução.</p>
        <div class="searchbar" role="search">
          <label for="q" class="sr" hidden>Buscar evento</label>
          <input id="q" class="input" type="search" placeholder="Procure pelo evento em que participou" autocomplete="off" value="${esc(filters.q)}" aria-label="Procure pelo evento em que participou">
          ${ICON.search}
        </div>
        <p class="quick-links">Tem uma senha de galeria privada? <a href="#/" data-private>Ver galerias privadas</a>
          <span>Experimente buscar: <a href="#/" data-try="araucarias">araucarias</a> ou <a href="#/" data-try="futsal infantl">futsal infantl</a> (com erro)</span></p></div>
        <div class="hero-shot"><img src="${photoUrl(PHOTOS.run[6], 800, 600)}" alt=""><span class="focus" style="inset:3% 26% 44% 35%"></span></div>
      </div></section>
      <div class="wrap">
        <div class="toolbar">
          <span class="count"></span>
          <div class="filters">
            <label class="filter">Data:<select id="f-date"><option value="">Selecione</option><option value="7">Últimos 7 dias</option><option value="30">Últimos 30 dias</option><option value="90">Últimos 3 meses</option></select></label>
            <label class="filter">Cidade:<select id="f-city"><option value="">Selecione</option>${cities.map((c) => `<option>${esc(c)}</option>`).join('')}</select></label>
            <label class="filter">Categoria:<select id="f-cat"><option value="">Selecione</option>${cats.map((c) => `<option>${esc(c)}</option>`).join('')}<option value="__privado">Galerias privadas</option></select></label>
          </div>
        </div>
        <div class="cards"></div>
        <nav class="pagination" aria-label="Páginas"></nav>
      </div>
      <div class="wrap"><section class="sell-strip"><div><h2>É fotógrafo? Venda as fotos do seu evento aqui</h2>
        <p>Crie sua página, envie as fotos e receba por Pix e cartão. Você define o preço.</p></div><a class="btn" href="#/para-fotografos">Quero vender minhas fotos</a></section></div>
      <section class="how-strip"><div class="wrap">
        <h2>Como funciona</h2>
        <ol class="how-steps">
          <li><h3>Encontre o evento</h3><p>Busque pelo nome do evento ou use os filtros de data, cidade e categoria.</p></li>
          <li><h3>Ache suas fotos</h3><p>Nos eventos abertos, procure pelo número de peito, pelo nome ou por uma selfie. Nas galerias privadas, use a senha.</p></li>
          <li><h3>Receba em alta</h3><p>Pague com Pix ou cartão e baixe as fotos sem marca d'água, ou envie sua seleção ao fotógrafo.</p></li>
        </ol>
      </div></section>`;
    $('#f-date').value = filters.date; $('#f-city').value = filters.city; $('#f-cat').value = filters.cat;
    function apply() {
      const now = new Date();
      let list = evs.filter((e) => {
        if (filters.cat === '__privado' && e.type !== 'privado') return false;
        if (filters.cat && filters.cat !== '__privado' && e.category !== filters.cat) return false;
        if (filters.city && e.city !== filters.city) return false;
        if (filters.date) { const days = (now - new Date(e.date + 'T12:00:00')) / 864e5; if (days > +filters.date || days < -1) return false; }
        return true;
      });
      if (filters.q.trim()) {
        list = list.map((e) => ({ e, s: fuzzyScore(filters.q, `${e.title} ${e.city} ${e.place} ${e.category} ${e.ownerName}`) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).map((x) => x.e);
      }
      const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
      filters.page = Math.min(filters.page, pages);
      $('.count').textContent = `${list.length} ${list.length === 1 ? 'evento' : 'eventos'}`;
      const slice = list.slice((filters.page - 1) * PER_PAGE, filters.page * PER_PAGE);
      $('.cards').innerHTML = slice.length ? slice.map(eventCard).join('')
        : `<div class="empty" style="grid-column:1/-1"><h2>Nenhum evento encontrado</h2><p>Confira o nome ou limpe os filtros para ver todos os eventos.</p><button class="btn outline clear">Limpar busca e filtros</button></div>`;
      const clr = $('.cards .clear'); if (clr) clr.onclick = () => { Object.assign(filters, { q: '', date: '', city: '', cat: '', page: 1 }); views.home(params, new URLSearchParams()); };
      $('.pagination').innerHTML = pages > 1 ? Array.from({ length: pages }, (_, i) => `<button data-p="${i + 1}" ${i + 1 === filters.page ? 'aria-current="page"' : ''}>${i + 1}</button>`).join('') : '';
      $$('.pagination button').forEach((b) => b.onclick = () => { filters.page = +b.dataset.p; apply(); $('.toolbar').scrollIntoView({ behavior: 'smooth' }); });
    }
    $('#q').addEventListener('input', (e) => { filters.q = e.target.value; filters.page = 1; apply(); });
    [['#f-date', 'date'], ['#f-city', 'city'], ['#f-cat', 'cat']].forEach(([s, k]) => $(s).addEventListener('change', (e) => { filters[k] = e.target.value; filters.page = 1; apply(); }));
    $$('[data-try]').forEach((a) => a.onclick = (e) => { e.preventDefault(); $('#q').value = a.dataset.try; filters.q = a.dataset.try; filters.page = 1; apply(); });
    $('[data-private]').onclick = (e) => { e.preventDefault(); $('#f-cat').value = '__privado'; filters.cat = '__privado'; filters.page = 1; apply(); };
    apply();
  };

  // ---------- Evento ----------
  views.evento = function ([id], query) {
    const ev = eventById(id); if (!ev || !canSee(ev)) return views.notFound();
    const sport = ['Corrida', 'Futebol', 'Vôlei', 'Tênis', 'Natação', 'Ciclismo'].includes(ev.category);
    const head = `<div class="wrap"><p class="crumbs"><a href="#/">Encontrar fotos</a> / ${esc(ev.title)}</p>
      <section class="event-head"><img src="${coverUrl(ev, 560, 420)}" alt="">
        <div><h1>${esc(ev.title)}</h1><div class="meta">
          <span class="meta-line">${ICON.pin}<span>${esc(ev.place)} · ${esc(ev.city)} – ${esc(ev.uf)}</span></span>
          <span class="meta-line">${ICON.cal}<span>${fmtEventDate(ev.date)}</span></span>
          <span class="meta-line by">${ICON.camera}<span>Fotos de <a href="#/fotografo/${ev.ownerSlug}">${esc(ev.ownerName)}</a></span></span></div>
          ${ev.visible ? '' : '<p class="notice" style="margin:.8rem 0 0">Prévia: este evento ainda não aparece para o público.</p>'}
          <div class="price-line">${ev.type === 'privado' ? `<span class="pill">${ICON.lock.replace('<svg', '<svg width="14" height="14"')} Galeria privada com senha</span>`
            : `<span class="pill accent">${brl(ev.price)} por foto</span><span class="pill">4 ou mais: ${brl(ev.packPrice)} no total</span><span class="pill">${esc(ev.category)}</span>`}</div>
        </div></section>`;
    if (ev.type === 'privado') {
      const people = getPeople().filter((p) => p.event === ev.id);
      main.innerHTML = `${head}
        <div class="finder"><h2 style="font-size:1.1rem">Encontre seu nome</h2>
          <p class="finder-note" style="margin:.2rem 0 1rem">As fotos deste evento são particulares. Escolha seu nome e digite a senha que o fotógrafo enviou.</p>
          <div class="field" style="max-width:420px;margin-bottom:1rem"><label for="pn">Seu nome</label><input id="pn" class="input" placeholder="Ex.: Laura" autocomplete="off"></div>
          <div class="people-list"></div></div></div>`;
      const render = () => {
        const q = $('#pn').value;
        const list = people.filter((p) => !q.trim() || fuzzyScore(q, p.name) > 0);
        $('.people-list').innerHTML = list.length ? list.map((p) => `<a class="person" href="#/acesso/${p.id}">${esc(p.name)} <span>${personPhotos(p).length} fotos</span></a>`).join('')
          : `<p class="muted">Nenhum nome encontrado. Confira com o fotógrafo se a sua galeria já foi liberada.</p>`;
      };
      $('#pn').addEventListener('input', render); render(); return;
    }
    const tab = query.get('busca') || (sport ? 'numero' : 'selfie');
    main.innerHTML = `${head}
      <section class="finder"><div class="tabs" role="tablist">
        ${sport ? `<button role="tab" data-tab="numero" aria-selected="${tab === 'numero'}">Número</button>` : ''}
        <button role="tab" data-tab="nome" aria-selected="${tab === 'nome'}">Nome</button>
        <button role="tab" data-tab="selfie" aria-selected="${tab === 'selfie'}">Selfie (reconhecimento facial)</button>
      </div><div class="tab-body"></div></section>
      <div class="pack-slot"></div>
      <div class="result-head"><h2 class="r-title">Todas as fotos</h2><span class="muted r-count"></span></div>
      <div class="grid results"></div></div>`;
    let current = ev.photos, sims = null;
    function showResults(list, title, similarity) {
      current = list; sims = similarity || null;
      $('.r-title').textContent = title; $('.r-count').textContent = `${list.length} ${list.length === 1 ? 'foto' : 'fotos'}`;
      const grid = $('.results');
      if (!list.length) { grid.innerHTML = `<div class="empty" style="grid-column:1/-1"><h2>Nenhuma foto encontrada</h2><p>Confira o número ou tente a busca por nome. As fotos podem levar até 24 horas para aparecer.</p></div>`; $('.pack-slot').innerHTML = ''; return; }
      grid.innerHTML = list.map((ph) => tile(ph, { selected: inCart(ev.id, ph.n), badge: sims ? `${sims[ph.n]}% parecido` : '',
        meta: `<span class="num">Foto ${ph.n}</span><button class="btn small ${inCart(ev.id, ph.n) ? '' : 'outline'}" data-cart="${ph.n}">${inCart(ev.id, ph.n) ? '✓ No carrinho' : brl(ev.price)}</button>` })).join('');
      lazyPaint(grid, (c) => ev.photos.find((x) => x.n === +c.dataset.n));
      $$('[data-open]', grid).forEach((fr) => {
        const open = () => lightbox(current, +fr.dataset.open, { label: (ph) => inCart(ev.id, ph.n) ? 'Tirar do carrinho' : `Adicionar ao carrinho (${brl(ev.price)})`,
          action: (ph) => toggleCart(ev.id, ph.n), onClose: () => showResults(current, $('.r-title').textContent, sims) });
        fr.addEventListener('click', open); fr.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
      });
      const isSearch = list.length !== ev.photos.length;
      if (isSearch && list.length >= 4) {
        $('.pack-slot').innerHTML = `<div class="pack-offer"><span>Leve todas as ${list.length} fotos por <b>${brl(ev.packPrice)}</b> (avulsas sairiam ${brl(list.length * ev.price)}).</span><button class="btn small take-all">Adicionar todas ao carrinho</button></div>`;
        $('.take-all').onclick = () => { const c = getCart(); list.forEach((ph) => { if (!inCart(ev.id, ph.n)) c.push({ ev: ev.id, n: ph.n }); }); setCart(c); showResults(current, $('.r-title').textContent, sims); toast(`${list.length} fotos no carrinho. Preço de pacote aplicado.`); };
      } else $('.pack-slot').innerHTML = '';
    }
    $('.results').addEventListener('click', (e) => {
      const b = e.target.closest('[data-cart]'); if (!b) return;
      const n = +b.dataset.cart, on = toggleCart(ev.id, n);
      b.textContent = on ? '✓ No carrinho' : brl(ev.price); b.classList.toggle('outline', !on); b.closest('.tile').classList.toggle('selected', on);
      toast(on ? `Foto ${n} adicionada ao carrinho.` : `Foto ${n} removida do carrinho.`);
    });
    function renderTab(t) {
      $$('.tabs button').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === t));
      const body = $('.tab-body');
      if (t === 'numero') {
        body.innerHTML = `<div class="finder-row"><div class="field"><label for="bib">Número de peito ou camisa</label><input id="bib" class="input" inputmode="numeric" autocomplete="off" placeholder="Ex.: 1287"></div></div>
          <p class="finder-note">A busca acontece enquanto você digita.${ev.custom ? '' : ' Para testar, use <button class="link-btn" data-fill="1287">1287</button>.'}</p>`;
        const i = $('#bib');
        const run = () => { const v = i.value.replace(/\D/g, ''); if (!v) return showResults(ev.photos, 'Todas as fotos');
          const r = ev.photos.filter((ph) => ph.runners.some((x) => x.bib === v));
          showResults(r.length ? r : ev.photos.filter((ph) => ph.runners.some((x) => x.bib.startsWith(v))), r.length ? `Fotos do número ${v}` : `Números que começam com ${v}`); };
        i.addEventListener('input', run); const f = $('[data-fill]', body); if (f) f.onclick = () => { i.value = f.dataset.fill; run(); };
      } else if (t === 'nome') {
        body.innerHTML = `<div class="finder-row"><div class="field"><label for="nm">Nome do participante</label><input id="nm" class="input" autocomplete="off" placeholder="Ex.: Mariana Costa"></div></div>
          <p class="finder-note">Aceita nome sem acento e pequenos erros.${ev.custom ? '' : ' Teste <button class="link-btn" data-fill="mariana cota">mariana cota</button>.'}</p>`;
        const i = $('#nm'); const people = [];
        ev.runners.forEach((r) => { if (r.name && !people.some((x) => x.bib === r.bib && x.name === r.name)) people.push(r); });
        const run = () => { const v = i.value.trim(); if (!v) return showResults(ev.photos, 'Todas as fotos');
          const found = people.map((r) => ({ r, s: fuzzyScore(v, r.name) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
          if (!found.length) return showResults([], 'Nenhum participante com esse nome');
          const top = found.filter((f) => f.s >= found[0].s - 0.01).slice(0, 3).map((f) => f.r);
          showResults(ev.photos.filter((ph) => ph.runners.some((x) => top.some((t2) => t2.bib === x.bib && t2.name === x.name))), `Fotos de ${top.map((r) => r.bib ? `${r.name} (${r.bib})` : r.name).join(', ')}`); };
        i.addEventListener('input', run); const f = $('[data-fill]', body); if (f) f.onclick = () => { i.value = f.dataset.fill; run(); };
      } else selfieTab(body, ev, showResults, query.get('auto'));
    }
    $$('.tabs button').forEach((b) => b.onclick = () => { renderTab(b.dataset.tab); if (b.dataset.tab !== 'selfie') showResults(ev.photos, 'Todas as fotos'); });
    showResults(ev.photos, 'Todas as fotos'); renderTab(tab);
    if (query.get('numero') && sport) { const i = $('#bib'); if (i) { i.value = query.get('numero'); i.dispatchEvent(new Event('input')); } }
  };

  // ---------- Selfie ----------
  let faceApiPromise = null;
  function loadFaceApi() {
    if (faceApiPromise) return faceApiPromise;
    faceApiPromise = new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1/dist/face-api.js';
      s.onload = async () => { try { await window.faceapi.nets.tinyFaceDetector.loadFromUri('https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1/model'); res(window.faceapi); } catch (e) { rej(e); } };
      s.onerror = rej; document.head.appendChild(s);
    });
    return faceApiPromise;
  }
  const withTimeout = (p, ms) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('timeout')), ms))]);
  function selfieTab(body, ev, showResults, auto) {
    body.innerHTML = `<div class="selfie"><div>
        <div class="selfie-drop" role="button" tabindex="0" aria-label="Enviar selfie"><span>Toque para tirar ou escolher uma selfie<br><small>ou arraste uma foto aqui</small></span></div>
        <input type="file" accept="image/*" capture="user" hidden>
        <p class="finder-note">Ou use uma selfie de exemplo:</p>
        <div class="samples">${SAMPLE_SELFIES.map((s, i) => `<button data-sample="${i}" aria-label="${s.label}"><img src="${photoUrl(s.id, 128, 128)}" alt=""></button>`).join('')}</div></div>
      <div style="display:grid;gap:1rem;align-content:start">
        <label class="check-line"><input type="checkbox" id="consent"> <span>Autorizo o uso da minha selfie apenas para encontrar minhas fotos neste evento. A imagem não é guardada depois da busca (LGPD).</span></label>
        <ol class="progress" aria-live="polite"></ol>
        <p class="finder-note">O rosto é <b>detectado de verdade</b> no seu navegador. A comparação com as fotos do evento é <b>simulada</b> nesta demonstração; na versão real ela roda no servidor em 1 a 2 segundos.</p></div></div>`;
    const drop = $('.selfie-drop', body), file = $('input[type=file]', body), consent = $('#consent', body);
    const need = () => { if (!consent.checked) { toast('Marque a autorização para usar a selfie.'); consent.focus(); return false; } return true; };
    drop.addEventListener('click', () => { if (need()) file.click(); });
    drop.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && need()) { e.preventDefault(); file.click(); } });
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('drag'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('drag'));
    drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('drag'); if (!need()) return; const f = e.dataTransfer.files[0]; if (f && f.type.startsWith('image/')) analyze(URL.createObjectURL(f), null, f.name + f.size); });
    file.onchange = () => { const f = file.files[0]; if (f) analyze(URL.createObjectURL(f), null, f.name + f.size); file.value = ''; };
    $$('[data-sample]', body).forEach((b) => b.onclick = () => { if (!need()) return;
      $$('[data-sample]', body).forEach((x) => x.classList.toggle('on', x === b)); const s = SAMPLE_SELFIES[+b.dataset.sample]; analyze(photoUrl(s.id, 520, 520), s, s.id); });
    let runId = 0;
    async function analyze(src, sample, seedStr) {
      const my = ++runId;
      drop.innerHTML = `<img alt="Sua selfie" crossorigin="anonymous"><canvas class="box"></canvas><div class="scan"></div>`;
      const img = $('img', drop); img.src = src;
      const prog = $('.progress', body); prog.innerHTML = '';
      const step = (t, c) => { const li = document.createElement('li'); li.textContent = t; li.className = c || 'run'; prog.appendChild(li); return li; };
      const s1 = step('Procurando o rosto na selfie');
      await new Promise((r) => img.complete ? r() : (img.onload = r, img.onerror = r));
      let det = null;
      try { const fa = await withTimeout(loadFaceApi(), 9000); const r = await withTimeout(fa.detectSingleFace(img, new fa.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.4 })), 5000); if (r) det = r.box; }
      catch (e) { det = undefined; }
      if (my !== runId) return;
      if (det) { drawBox(img, $('canvas.box', drop), det); s1.textContent = 'Rosto detectado'; s1.className = 'ok'; }
      else if (det === null) { s1.textContent = 'Não encontramos um rosto. Tente outra selfie, de frente e com boa luz.'; s1.className = ''; const sc = $('.scan', drop); if (sc) sc.remove(); return; }
      else { s1.textContent = 'Rosto detectado (modo sem internet, simulado)'; s1.className = 'ok'; }
      const s2 = step('Gerando a assinatura do rosto'); await new Promise((r) => setTimeout(r, 500)); if (my !== runId) return; s2.className = 'ok';
      const s3 = step(`Comparando com ${ev.indexed.toLocaleString('pt-BR')} fotos já indexadas`); await new Promise((r) => setTimeout(r, 800)); if (my !== runId) return; s3.className = 'ok';
      const sc = $('.scan', drop); if (sc) sc.remove();
      let list;
      if (sample && sample.match) list = ev.photos.filter((ph) => ph.runners.some((x) => x.name === sample.match));
      if (!list || !list.length) {
        let h = 0; for (const ch of String(seedStr)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
        const count = Math.min(ev.photos.length, 3 + (h % 4)); const picks = new Set();
        while (picks.size < count) { h = (h * 1103515245 + 12345) >>> 0; picks.add(ev.photos[h % ev.photos.length].n); }
        list = ev.photos.filter((ph) => picks.has(ph.n));
      }
      const sm = {}; list.forEach((ph, i) => { sm[ph.n] = 97 - ((ph.n * 7 + i * 3) % 9); }); list.sort((a, b) => sm[b.n] - sm[a.n]);
      step(`${list.length} fotos encontradas`, 'ok');
      showResults(list, 'Fotos parecidas com a sua selfie', sm);
    }
    if (auto !== null && auto !== undefined) { consent.checked = true; setTimeout(() => $(`[data-sample="${+auto || 0}"]`, body).click(), 200); }
  }
  function drawBox(img, canvas, box) {
    const W = img.clientWidth, H = img.clientHeight; canvas.width = W; canvas.height = H;
    const s = Math.max(W / img.naturalWidth, H / img.naturalHeight), ox = (W - img.naturalWidth * s) / 2, oy = (H - img.naturalHeight * s) / 2;
    const ctx = canvas.getContext('2d'); ctx.strokeStyle = '#F39A1B'; ctx.lineWidth = 3;
    const x = box.x * s + ox, y = box.y * s + oy, w = box.width * s, h = box.height * s, c = Math.min(w, h) * 0.22;
    ctx.beginPath();
    [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]].forEach(([px, py, dx, dy]) => { ctx.moveTo(px + dx * c, py); ctx.lineTo(px, py); ctx.lineTo(px, py + dy * c); });
    ctx.stroke();
  }

  // ---------- Galeria privada: senha ----------
  views.acesso = function ([pid]) {
    const p = getPeople().find((x) => x.id === pid); if (!p || !eventById(p.event) || !canSee(eventById(p.event))) return views.notFound();
    if (session.get('unlock_' + pid)) { location.replace(`#/galeria/${pid}`); return; }
    const ev = eventById(p.event);
    main.innerHTML = `<div class="wrap"><p class="crumbs"><a href="#/">Encontrar fotos</a> / <a href="#/evento/${ev.id}">${esc(ev.title)}</a> / ${esc(p.name)}</p>
      <form class="lock-card" novalidate>
        <span class="lock-icon">${ICON.lock}</span>
        <div><h1 style="font-size:1.4rem">Olá, ${esc(firstName(p.name))}</h1><p class="muted">${esc(ev.title)} · ${personPhotos(p).length} fotos</p></div>
        ${pwField('pw', 'Senha da galeria', 'off')}
        <p class="form-error" id="pw-err" aria-live="assertive"></p>
        <button class="btn block" type="submit">Abrir minha galeria</button>
        <p class="demo-hint">Senha de demonstração: <code>${esc(p.password)}</code> <button type="button" class="link-btn fill">preencher</button></p>
        <p class="hint">Não recebeu a senha? Fale com o fotógrafo. Cada cliente tem a sua.</p>
      </form></div>`;
    bindPwToggle(main);
    const f = $('form', main), pw = $('#pw');
    $('.fill').onclick = () => { pw.value = p.password; pw.focus(); };
    f.onsubmit = (e) => { e.preventDefault();
      if (pw.value.trim() === p.password) { session.set('unlock_' + pid, true); location.hash = `#/galeria/${pid}`; }
      else { $('#pw-err').textContent = pw.value ? 'Senha incorreta. Confira a senha que o fotógrafo enviou.' : 'Digite a senha para continuar.'; f.classList.remove('shake'); void f.offsetWidth; f.classList.add('shake'); pw.focus(); } };
  };

  // ---------- Galeria privada: seleção ----------
  views.galeria = function ([pid]) {
    const p = getPeople().find((x) => x.id === pid); if (!p || !eventById(p.event) || !canSee(eventById(p.event))) return views.notFound();
    if (!session.get('unlock_' + pid)) { location.replace(`#/acesso/${pid}`); return; }
    const ev = eventById(p.event), photos = personPhotos(p);
    const sel = new Set(store.get('sel_' + pid, [])); const save = () => store.set('sel_' + pid, Array.from(sel));
    main.innerHTML = `<div class="wrap"><p class="crumbs"><a href="#/">Encontrar fotos</a> / <a href="#/evento/${ev.id}">${esc(ev.title)}</a> / ${esc(p.name)}</p>
      <div class="page-title" style="padding-top:0"><h1>Fotos de ${esc(p.name)}</h1><p>Toque na foto para ampliar e marque as que você quer receber. O fotógrafo recebe a lista e envia as originais, sem marca d'água.</p></div>
      <div class="gallery-bar"><p><b class="sel-n">0</b> <span class="muted">de ${photos.length} fotos escolhidas</span></p>
        <div class="gallery-actions"><button class="btn small outline clear">Limpar</button><button class="btn small review">Revisar e enviar</button><button class="btn small outline logout">Sair</button></div></div>
      <details class="protect-note"><summary>Por que não dá para baixar as fotos daqui?</summary><div>
        <p>As fotos aparecem pequenas, com marca d'água, e o clique direito e o arrastar ficam bloqueados.</p>
        <p>Nenhum site impede 100% a cópia (sempre existe o print de tela). A proteção de verdade, na versão real, é o servidor só entregar esta versão pequena com marca d'água.</p></div></details>
      <div class="grid">${photos.map((ph) => tile(ph, { selected: sel.has(ph.n), meta: `<span class="num">${ph.n}</span><label class="check"><input type="checkbox" data-sel="${ph.n}" ${sel.has(ph.n) ? 'checked' : ''}> <span>${sel.has(ph.n) ? 'Escolhida' : 'Escolher'}</span></label>` })).join('')}</div></div>`;
    const byN = (n) => photos.find((x) => x.n === n);
    lazyPaint(main, (c) => byN(+c.dataset.n));
    function refresh() {
      $('.sel-n').textContent = sel.size; $('.review').textContent = sel.size ? `Revisar e enviar (${sel.size})` : 'Revisar e enviar'; $('.review').disabled = !sel.size;
      $$('.tile', main).forEach((t) => { const on = sel.has(+t.dataset.n); t.classList.toggle('selected', on); $('input', t).checked = on; $('.check span', t).textContent = on ? 'Escolhida' : 'Escolher'; });
    }
    const toggle = (n, on) => { ((on === undefined) ? !sel.has(n) : on) ? sel.add(n) : sel.delete(n); save(); refresh(); };
    refresh();
    $('.grid', main).addEventListener('change', (e) => { if (e.target.dataset.sel) toggle(+e.target.dataset.sel, e.target.checked); });
    const open = (n) => lightbox(photos, n, { label: (ph) => sel.has(ph.n) ? 'Remover da escolha' : 'Escolher esta foto', action: (ph) => toggle(ph.n) });
    $$('[data-open]', main).forEach((fr) => { fr.onclick = () => open(+fr.dataset.open); fr.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(+fr.dataset.open); } }; });
    $('.clear').onclick = () => { sel.clear(); save(); refresh(); };
    $('.logout').onclick = () => { sessionStorage.removeItem('lenshubb_unlock_' + pid); location.hash = `#/evento/${ev.id}`; };
    $('.review').onclick = () => {
      const back = document.createElement('div'); back.className = 'backdrop';
      const d = document.createElement('aside'); d.className = 'drawer'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true');
      document.body.append(back, d);
      const close = () => { back.remove(); d.remove(); document.removeEventListener('keydown', k); };
      const k = (e) => { if (e.key === 'Escape') close(); };
      function paint() {
        const nums = Array.from(sel).sort((a, b) => a - b);
        d.innerHTML = `<header><div><h2>Revise sua escolha</h2><p class="muted">${esc(ev.title)}</p></div><button class="close-x" aria-label="Fechar">×</button></header>
          <div class="body">${nums.length ? `<p style="font-weight:700">${nums.length === 1 ? 'Você escolheu a foto' : `Você escolheu ${nums.length} fotos:`} ${listNums(nums)}</p>
            <div class="mini-grid protected">${nums.map((n) => `<div class="mini"><canvas data-n="${n}"></canvas><span>${n}</span><button data-rm="${n}" aria-label="Remover foto ${n}">×</button></div>`).join('')}</div>
            <div class="field"><label for="msg">Recado para o fotógrafo (opcional)</label><textarea id="msg" class="input" placeholder="Ex.: quero a foto 13 impressa em 20x30."></textarea></div>`
            : '<p class="muted">Nenhuma foto escolhida. Feche e marque as fotos que você quer.</p>'}</div>
          <footer><button class="btn send" ${nums.length ? '' : 'disabled'}>Enviar ao fotógrafo</button><button class="btn outline keep">Continuar escolhendo</button></footer>`;
        $$('canvas', d).forEach((c) => paintPhoto(c, byN(+c.dataset.n), 'mini'));
        $$('[data-rm]', d).forEach((b) => b.onclick = () => { const m = $('#msg', d), keep = m ? m.value : ''; toggle(+b.dataset.rm, false); paint(); if ($('#msg', d)) $('#msg', d).value = keep; });
        $('.close-x', d).onclick = close; $('.keep', d).onclick = close;
        $('.send', d).onclick = () => {
          const u = currentUser();
          const o = addOrder({ id: nextId('P', 1041), type: 'selecao', person: p.name, personId: p.id, userId: u ? u.id : null, event: ev.title, eventId: ev.id, owner: ev.owner, photos: nums,
            message: ($('#msg', d) || {}).value || '', date: new Date().toISOString(), status: 'novo' });
          close(); location.hash = `#/enviado/${o.id}`;
        };
      }
      back.onclick = close; document.addEventListener('keydown', k); paint();
    };
  };

  views.enviado = function ([oid]) {
    const o = getOrders().find((x) => x.id === oid); if (!o) return views.notFound();
    const msg = `${o.person} selecionou as fotos ${listNums(o.photos)}`;
    main.innerHTML = `<div class="wrap"><section class="done"><div>
        <span class="status atendido">Pedido ${o.id}</span>
        <h1 style="margin-top:.8rem">Seleção enviada ao fotógrafo</h1>
        <p>O fotógrafo recebeu sua lista com ${o.photos.length} ${o.photos.length === 1 ? 'foto' : 'fotos'}: ${listNums(o.photos)}. Você recebe as originais em alta resolução pelo contato combinado.</p>
        <div class="actions"><a class="btn" href="#/galeria/${o.personId}">Voltar à galeria</a></div></div>
      <div><div class="phone"><div class="phone-screen"><p class="phone-time">Celular do fotógrafo</p>
        <div class="notif"><div class="app"><span>Lens Hubb</span><span>agora</span></div><strong>Novo pedido ${o.id}</strong>${esc(msg)}</div>
        <div class="notif"><div class="app"><span>E-mail</span><span>agora</span></div><strong>${esc(o.event)}</strong>${esc(msg)}.${o.message ? ` Recado: “${esc(o.message)}”` : ''}</div>
      </div></div><p class="hint" style="text-align:center;margin-top:.6rem">Simulação do aviso que o fotógrafo recebe.</p></div></section></div>`;
  };

  // ---------- Carrinho e pagamento ----------
  views.carrinho = function () {
    const t = cartTotals();
    if (!t.lines.length) { main.innerHTML = `<div class="wrap"><div class="page-title"><h1>Carrinho</h1></div><div class="empty"><h2>Seu carrinho está vazio</h2><p>Encontre seu evento e adicione as fotos em que você aparece.</p><a class="btn" href="#/">Encontrar fotos</a></div></div>`; return; }
    main.innerHTML = `<div class="wrap"><div class="page-title"><h1>Carrinho</h1></div><section class="cart"><div>
      ${t.lines.map((l) => `<h2 style="font-size:1.05rem;margin:0 0 .6rem">${esc(l.ev.title)}</h2>
        <ul class="cart-items protected" style="margin-bottom:.6rem">${l.nums.map((n) => `<li><canvas data-ev="${l.ev.id}" data-n="${n}"></canvas>
          <span><b>Foto ${n}</b><br><span class="hint">Arquivo em alta resolução, sem marca d'água</span></span>
          <span style="text-align:right"><b>${brl(l.ev.price)}</b><br><button class="link-btn" data-rm="${l.ev.id}|${n}" style="font-size:13px">Remover</button></span></li>`).join('')}</ul>
        ${l.pack < l.full ? `<p class="hint" style="color:var(--ok);margin-bottom:1.2rem">Preço de pacote aplicado: ${l.nums.length} fotos por ${brl(l.pack)}.</p>` : l.nums.length === 3 ? `<p class="hint" style="margin-bottom:1.2rem">Adicione mais 1 foto deste evento e pague ${brl(l.ev.packPrice)} por todas.</p>` : ''}`).join('')}</div>
      <aside class="summary"><div class="row"><span>${getCart().length} fotos</span><span>${brl(t.subtotal)}</span></div>
        ${t.discount > 0.001 ? `<div class="row" style="color:var(--ok)"><span>Desconto de pacote</span><span>− ${brl(t.discount)}</span></div>` : ''}
        <div class="row total"><span>Total</span><span>${brl(t.total)}</span></div>
        <a class="btn block" href="#/checkout">Finalizar compra</a><a class="btn outline block" href="#/">Continuar comprando</a>
        <p class="hint">Pagamento por Pix ou cartão.</p></aside></section></div>`;
    $$('canvas', main).forEach((c) => paintPhoto(c, eventById(c.dataset.ev).photos.find((x) => x.n === +c.dataset.n), 'mini'));
    $$('[data-rm]', main).forEach((b) => b.onclick = () => { const [e, n] = b.dataset.rm.split('|'); toggleCart(e, +n); views.carrinho(); });
  };
  views.checkout = function () {
    const t = cartTotals(); if (!t.lines.length) { location.replace('#/carrinho'); return; }
    const u = currentUser();
    if (!u) { toast('Entre ou crie sua conta para finalizar a compra.'); location.replace('#/entrar?volta=checkout'); return; }
    main.innerHTML = `<div class="wrap"><div class="page-title"><h1>Pagamento</h1><p>Demonstração: nenhum valor é cobrado.</p></div>
      <section class="cart"><form class="pay-form box" novalidate>
        <h2>Comprando como ${esc(u.name)}</h2><p class="hint" style="margin-top:-.6rem">As fotos vão para ${esc(u.email)} e ficam em “Minha conta”.</p>
        <fieldset style="border:0;padding:0;margin:0"><legend class="label" style="margin-bottom:.5rem">Forma de pagamento</legend>
          <div class="pay-options"><label><input type="radio" name="pm" value="Pix" checked> Pix <small>aprovação na hora</small></label>
            <label><input type="radio" name="pm" value="Cartão de crédito"> Cartão de crédito <small>em até 3x</small></label></div></fieldset>
        <button class="btn block" type="submit">Pagar ${brl(t.total)}</button>
        <p class="hint">Na versão real, o pagamento acontece na tela segura do Mercado Pago. A Lens Hubb nunca vê o número do cartão.</p></form>
      <aside class="summary">${t.lines.map((l) => `<div class="row"><span>${esc(l.ev.title)}<br><small class="muted">Fotos ${listNums(l.nums)}</small></span><span>${brl(l.pack)}</span></div>`).join('')}
        <div class="row total"><span>Total</span><span>${brl(t.total)}</span></div></aside></section></div>`;
    $('.pay-form').onsubmit = (e) => { e.preventDefault(); payStep(u, $('input[name=pm]:checked').value, t); };
  };
  function payStep(u, pm, t) {
    const code = '00020126580014BR.GOV.BCB.PIX0136LENSHUBB-DEMO-' + Math.random().toString(36).slice(2, 10).toUpperCase() + '5204000053039865802BR5910LENS HUBB6008CURITIBA';
    main.innerHTML = `<div class="wrap"><div class="page-title"><h1>${pm === 'Pix' ? 'Pague com Pix' : 'Pagamento com cartão'}</h1><p>Total de ${brl(t.total)}. Demonstração: nenhum valor é cobrado.</p></div>
      ${pm === 'Pix' ? `<section class="pix"><canvas width="29" height="29" aria-label="QR Code ilustrativo"></canvas><div>
          <p><b>Abra o app do seu banco, escolha Pix e leia o QR Code</b>, ou use o código copia e cola:</p><code>${code}</code>
          <p class="hint" style="margin-top:.8rem">Na versão real, o Mercado Pago avisa o site assim que o Pix cai e as fotos são liberadas sozinhas.</p></div></section>`
        : `<section class="pix" style="grid-template-columns:1fr"><p>Na versão real, aqui abre a tela segura do Mercado Pago (Checkout Pro), onde a pessoa digita o cartão. A Lens Hubb só recebe o aviso de “pagamento aprovado”.</p></section>`}
      <div style="display:flex;gap:.6rem;margin:1.4rem 0 3rem;flex-wrap:wrap"><button class="btn approve">Simular pagamento aprovado</button><a class="btn outline" href="#/carrinho">Voltar ao carrinho</a></div></div>`;
    window.scrollTo({ top: 0, behavior: 'instant' });
    const cv = $('.pix canvas');
    if (cv) { const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 29, 29); ctx.fillStyle = '#1B2130';
      let h = 7; for (let y = 0; y < 29; y++) for (let x = 0; x < 29; x++) { h = (h * 1103515245 + 12345) >>> 0; if ((h >> 16) % 2) ctx.fillRect(x, y, 1, 1); }
      [[0, 0], [22, 0], [0, 22]].forEach(([x, y]) => { ctx.fillStyle = '#1B2130'; ctx.fillRect(x, y, 7, 7); ctx.fillStyle = '#fff'; ctx.fillRect(x + 1, y + 1, 5, 5); ctx.fillStyle = '#1B2130'; ctx.fillRect(x + 2, y + 2, 3, 3); }); }
    $('.approve').onclick = () => {
      const o = addOrder({ id: nextId('V', 2310), type: 'venda', userId: u.id, person: u.name, email: u.email, event: t.lines.map((l) => l.ev.title).join(' e '),
        items: t.lines.map((l) => ({ ev: l.ev.id, title: l.ev.title, owner: l.ev.owner, nums: l.nums, total: l.pack, rate: commission() })), photos: t.lines.flatMap((l) => l.nums), total: t.total, payment: pm, date: new Date().toISOString(), status: 'pago' });
      setCart([]); location.hash = `#/compra/${o.id}`;
    };
  }
  views.compra = function ([oid]) {
    const o = getOrders().find((x) => x.id === oid); if (!o) return views.notFound();
    main.innerHTML = `<div class="wrap"><section class="done"><div>
        <span class="status entregue">Compra ${o.id}</span><h1 style="margin-top:.8rem">Pagamento aprovado</h1>
        <p>Obrigado, ${esc(firstName(o.person))}! Suas ${o.photos.length} fotos estão liberadas em alta resolução, sem marca d'água. Elas também ficam guardadas em “Minha conta”.</p>
        <div class="actions"><button class="btn dl">Baixar fotos (.zip)</button><a class="btn outline" href="#/conta?aba=fotos">Ir para minhas fotos</a></div>
        <ul class="cart-items" style="margin-top:1.6rem">${(o.items || []).flatMap((it) => it.nums.map((n) => `<li><canvas data-ev="${it.ev}" data-n="${n}"></canvas><span><b>Foto ${n}</b><br><span class="hint">${esc((eventById(it.ev) || {}).title || '')}</span></span><span class="status entregue">liberada</span></li>`)).join('')}</ul></div>
      <div><div class="phone"><div class="phone-screen"><p class="phone-time">Celular do fotógrafo</p>
        <div class="notif"><div class="app"><span>Lens Hubb</span><span>agora</span></div><strong>Nova venda ${o.id}</strong>${esc(o.person)} comprou ${o.photos.length} fotos por ${brl(o.total)} via ${esc(o.payment)}.</div>
        <div class="notif"><div class="app"><span>Mercado Pago</span><span>agora</span></div><strong>Pagamento recebido</strong>${brl(o.total)} (demonstração).</div></div></div></div></section></div>`;
    $$('canvas', main).forEach((c) => { const ev = eventById(c.dataset.ev); if (ev) paintPhoto(c, ev.photos.find((x) => x.n === +c.dataset.n), 'mini', true); });
    $('.dl').onclick = () => toast('Na versão real, aqui baixa um arquivo .zip com as fotos originais.');
  };

  // ---------- Entrar, cadastro, recuperar senha ----------
  const AUTH_IMG = photoUrl(PHOTOS.run[8], 900, 1200);
  function authPage(inner, side) { return `<section class="auth-page"><div class="auth-side" style="background-image:url('${AUTH_IMG}')"><p>${side}</p></div><div class="auth-box">${inner}</div></section>`; }
  views.entrar = function (params, query) {
    const volta = query.get('volta') || '';
    main.innerHTML = authPage(`<form class="auth-form" novalidate>
        <h1>Entrar</h1><p class="sub">Para quem compra e para quem vende.</p>
        <button type="button" class="btn outline block google-btn">${ICON.google} Entrar com Google</button>
        <div class="divider">ou com e-mail</div>
        <div class="field"><label for="le">E-mail</label><input id="le" class="input" type="email" autocomplete="username" placeholder="voce@exemplo.com"></div>
        ${pwField('lp', 'Senha', 'current-password')}
        <div style="display:flex;justify-content:space-between;align-items:center"><label class="check-line"><input type="checkbox" checked> Manter conectado</label><a href="#/recuperar" style="font-size:13.5px;color:var(--accent);font-weight:600">Esqueci minha senha</a></div>
        <p class="form-error" aria-live="assertive"></p>
        <button class="btn block" type="submit">Entrar</button>
        <p class="demo-hint">Contas de teste: <button type="button" class="link-btn" data-demo="mariana@exemplo.com|mariana123">cliente</button> ou <button type="button" class="link-btn" data-demo="ana@exemplo.com|fotos2026">fotógrafo</button>. Clique para preencher.</p>
        <p class="auth-foot">Ainda não tem conta? <a href="#/cadastro${volta ? '?volta=' + volta : ''}">Cadastre-se</a><br>Quer vender suas fotos? <a href="#/cadastro-fotografo">Crie sua página</a></p>
      </form>`, 'Suas fotos de evento, num só lugar.');
    bindPwToggle(main);
    if (query.get('exemplo')) { $('#le').value = 'mariana@exemplo.com'; $('#lp').value = 'mariana123'; }
    $$('[data-demo]', main).forEach((b) => b.onclick = () => { [$('#le').value, $('#lp').value] = b.dataset.demo.split('|'); });
    $('.google-btn').onclick = () => toast('Na versão real, o login com Google é feito pelo Supabase. Aqui, use e-mail e senha.');
    $('form', main).onsubmit = async (e) => {
      e.preventDefault(); const err = $('.form-error', main);
      const em = $('#le').value.trim(), pw = $('#lp').value;
      if (!validEmail(em)) { err.textContent = 'Digite um e-mail válido, como voce@exemplo.com.'; return $('#le').focus(); }
      if (!pw) { err.textContent = 'Digite sua senha.'; return $('#lp').focus(); }
      const u = await checkLogin(em, pw);
      if (!u) { err.textContent = 'E-mail ou senha incorretos. Confira e tente de novo.'; return; }
      setSession(u); toast(`Bem-vindo(a), ${firstName(u.name)}!`);
      location.hash = volta ? `#/${volta}` : homeFor(u);
    };
  };
  views.cadastro = function (params, query) {
    const volta = query.get('volta') || '';
    main.innerHTML = authPage(`<form class="auth-form" novalidate>
        <h1>Criar conta</h1><p class="sub">Para comprar suas fotos. É fotógrafo? <a href="#/cadastro-fotografo" style="color:var(--accent);font-weight:600">Crie sua página de vendas</a>.</p>
        <button type="button" class="btn outline block google-btn">${ICON.google} Cadastrar com Google</button>
        <div class="divider">ou com e-mail</div>
        <div class="field"><label for="cn">Nome completo</label><input id="cn" class="input" autocomplete="name"></div>
        <div class="row2"><div class="field"><label for="ce">E-mail</label><input id="ce" class="input" type="email" autocomplete="email"></div>
          <div class="field"><label for="cp">Celular (WhatsApp)</label><input id="cp" class="input" inputmode="tel" autocomplete="tel" placeholder="(41) 99999-9999"></div></div>
        ${pwField('cs', 'Crie uma senha', 'new-password')}
        <div class="pw-meter" aria-hidden="true"><span></span></div><p class="hint" style="margin-top:-.6rem">Mínimo de 8 caracteres, com letras e números.</p>
        ${pwField('cs2', 'Repita a senha', 'new-password')}
        <label class="check-line"><input type="checkbox" id="terms"> <span>Li e aceito os termos de uso e a política de privacidade.</span></label>
        <p class="form-error" aria-live="assertive"></p>
        <button class="btn block" type="submit">Criar minha conta</button>
        <p class="auth-foot">Já tem conta? <a href="#/entrar${volta ? '?volta=' + volta : ''}">Entrar</a></p>
      </form>`, 'Crie sua conta e acompanhe todas as suas fotos.');
    bindPwToggle(main); bindMeter($('#cs'), $('.pw-meter'));
    $('#cp').addEventListener('input', (e) => { e.target.value = maskPhone(e.target.value); });
    if (query.get('exemplo')) { $('#cn').value = 'Leandro Exemplo'; $('#ce').value = 'leandro@exemplo.com'; $('#cp').value = '(41) 99999-1234'; $('#cs').value = 'Fotos2026'; $('#cs2').value = 'Fotos2026'; $('#terms').checked = true; $('#cs').dispatchEvent(new Event('input')); }
    $('.google-btn').onclick = () => toast('Na versão real, o cadastro com Google é feito pelo Supabase.');
    $('form', main).onsubmit = async (e) => {
      e.preventDefault(); const err = $('.form-error', main);
      const name = $('#cn').value.trim(), em = $('#ce').value.trim().toLowerCase(), ph = $('#cp').value, pw = $('#cs').value;
      if (name.split(' ').filter(Boolean).length < 2) { err.textContent = 'Digite nome e sobrenome.'; return $('#cn').focus(); }
      if (!validEmail(em)) { err.textContent = 'Digite um e-mail válido.'; return $('#ce').focus(); }
      if (getUsers().some((u) => u.email === em)) { err.innerHTML = 'Este e-mail já tem conta. <a href="#/entrar">Entrar</a> ou <a href="#/recuperar">recuperar a senha</a>.'; return; }
      const prob = passwordProblem(pw); if (prob) { err.textContent = prob; return $('#cs').focus(); }
      if (pw !== $('#cs2').value) { err.textContent = 'As senhas não são iguais.'; return $('#cs2').focus(); }
      if (!$('#terms').checked) { err.textContent = 'Para criar a conta, aceite os termos de uso.'; return; }
      const u = await makeUser({ name, email: em, phone: ph, role: 'cliente' }, pw);
      const all = getUsers(); all.push(u); setUsers(all); setSession(u);
      toast('Conta criada! Na versão real, enviamos um e-mail para confirmar o endereço.');
      location.hash = volta ? `#/${volta}` : '#/conta';
    };
  };
  views.recuperar = function () {
    main.innerHTML = authPage(`<form class="auth-form step1" novalidate>
        <h1>Recuperar senha</h1><p class="sub">Digite o e-mail da sua conta. Vamos enviar um código para criar uma nova senha.</p>
        <div class="field"><label for="re">E-mail</label><input id="re" class="input" type="email" autocomplete="email"></div>
        <p class="form-error" aria-live="assertive"></p>
        <button class="btn block" type="submit">Enviar código</button>
        <p class="auth-foot"><a href="#/entrar">Voltar para entrar</a></p></form>`, 'Esqueceu a senha? Acontece. Vamos resolver.');
    $('form', main).onsubmit = (e) => {
      e.preventDefault(); const em = $('#re').value.trim().toLowerCase(), err = $('.form-error', main);
      if (!validEmail(em)) { err.textContent = 'Digite um e-mail válido.'; return; }
      const u = getUsers().find((x) => x.email === em);
      const code = String(100000 + Math.floor(Math.random() * 900000));
      $('.auth-box').innerHTML = `<form class="auth-form" novalidate><h1>Crie uma nova senha</h1>
        <p class="sub">Se existir uma conta com ${esc(em)}, enviamos um código de 6 dígitos.</p>
        ${u ? `<p class="demo-hint">Demonstração: o código enviado seria <code>${code}</code></p>` : '<p class="demo-hint">Demonstração: não existe conta com esse e-mail.</p>'}
        <div class="field"><label for="rc">Código</label><input id="rc" class="input" inputmode="numeric" maxlength="6"></div>
        ${pwField('rn', 'Nova senha', 'new-password')}
        <p class="form-error" aria-live="assertive"></p><button class="btn block" type="submit">Salvar nova senha</button></form>`;
      bindPwToggle(main);
      $('form', main).onsubmit = async (ev2) => {
        ev2.preventDefault(); const err2 = $('.form-error', main);
        if (!u || $('#rc').value.trim() !== code) { err2.textContent = 'Código inválido. Confira o e-mail recebido.'; return; }
        const prob = passwordProblem($('#rn').value); if (prob) { err2.textContent = prob; return; }
        const all = getUsers(), me = all.find((x) => x.id === u.id); me.salt = newSalt(); me.passHash = await hashPassword($('#rn').value, me.salt); setUsers(all);
        toast('Senha alterada. Entre com a nova senha.'); location.hash = '#/entrar';
      };
    };
  };

  // ---------- Minha conta ----------
  views.conta = function (params, query) {
    const u = currentUser(); if (!u) { location.replace('#/entrar?volta=conta'); return; }
    const aba = query.get('aba') || 'pedidos';
    const mine = getOrders().filter((o) => o.userId === u.id);
    const menu = [['pedidos', 'Meus pedidos'], ['fotos', 'Minhas fotos'], ['dados', 'Meus dados'], ['senha', 'Alterar senha']];
    let content = '';
    if (aba === 'pedidos') {
      content = `<h1>Meus pedidos</h1>${mine.length ? mine.map((o) => `<div class="order-row"><div><p class="t">${o.type === 'venda' ? `Compra ${o.id}` : `Seleção ${o.id}`} · ${esc(o.event)}</p>
          <p class="s">${fmtDateTime(o.date)} · Fotos ${listNums(o.photos)}${o.total ? ` · ${brl(o.total)} via ${esc(o.payment)}` : ''}</p></div>
          <span class="status ${o.status}">${({ novo: 'Enviado ao fotógrafo', pago: 'Pago', entregue: 'Entregue', atendido: 'Atendido' })[o.status]}</span></div>`).join('')
        : `<div class="empty"><h2>Você ainda não tem pedidos</h2><p>Encontre seu evento e compre suas fotos.</p><a class="btn" href="#/">Encontrar fotos</a></div>`}`;
    } else if (aba === 'fotos') {
      const items = mine.filter((o) => o.type === 'venda').flatMap((o) => (o.items || []).flatMap((it) => it.nums.map((n) => ({ ev: it.ev, n }))));
      content = `<h1>Minhas fotos</h1>${items.length ? `<p class="muted" style="margin-bottom:1rem">Fotos compradas, sem marca d'água. Na versão real, o botão baixa o arquivo original.</p>
        <div class="grid">${items.map((it) => `<figure class="tile"><div class="frame"><canvas data-ev="${it.ev}" data-n="${it.n}"></canvas></div><figcaption class="meta"><span class="num">Foto ${it.n}</span><button class="btn small outline dl">Baixar</button></figcaption></figure>`).join('')}</div>`
        : `<div class="empty"><h2>Nenhuma foto comprada ainda</h2><p>Quando você comprar, as fotos aparecem aqui para baixar quando quiser.</p><a class="btn" href="#/">Encontrar fotos</a></div>`}`;
    } else if (aba === 'dados') {
      content = `<h1>Meus dados</h1><form class="box dados" novalidate>
        <div class="field"><label for="dn">Nome completo</label><input id="dn" class="input" value="${esc(u.name)}"></div>
        <div class="field"><label for="de">E-mail</label><input id="de" class="input" value="${esc(u.email)}" disabled><p class="hint">Para trocar o e-mail, fale com o suporte.</p></div>
        <div class="field"><label for="dp">Celular (WhatsApp)</label><input id="dp" class="input" value="${esc(u.phone)}"></div>
        <div><button class="btn" type="submit">Salvar alterações</button></div></form>`;
    } else {
      content = `<h1>Alterar senha</h1><form class="box senha" novalidate>${pwField('sa', 'Senha atual', 'current-password')}${pwField('sn', 'Nova senha', 'new-password')}<p class="hint">Mínimo de 8 caracteres, com letras e números.</p>
        <p class="form-error" aria-live="assertive"></p><div><button class="btn" type="submit">Alterar senha</button></div></form>`;
    }
    main.innerHTML = `<div class="wrap"><section class="account"><nav class="side-menu" aria-label="Minha conta">
        <div style="display:flex;gap:.6rem;align-items:center;padding:.5rem .6rem .8rem"><span class="avatar">${esc(initials(u.name))}</span><div><b style="font-size:14px">${esc(u.name)}</b><br><span class="hint">${({ admin: 'Administrador', fotografo: 'Fotógrafo' })[u.role] || 'Cliente'}</span></div></div>
        ${menu.map(([k, l]) => `<a href="#/conta?aba=${k}" ${k === aba ? 'aria-current="page"' : ''}>${l}</a>`).join('')}
        ${u.role === 'cliente' ? '' : `<a href="${homeFor(u)}">Meu painel</a>`}
        <button class="logout">Sair</button></nav><div>${content}</div></section></div>`;
    $('.logout').onclick = () => { setSession(null); toast('Você saiu da sua conta.'); location.hash = '#/'; };
    $$('canvas[data-ev]', main).forEach((c) => { const ev = eventById(c.dataset.ev); if (ev) paintPhoto(c, ev.photos.find((x) => x.n === +c.dataset.n), 'thumb', true); });
    $$('.dl', main).forEach((b) => b.onclick = () => toast('Na versão real, aqui baixa a foto original.'));
    const fd = $('.dados'); if (fd) fd.onsubmit = (e) => { e.preventDefault(); const all = getUsers(), me = all.find((x) => x.id === u.id); me.name = $('#dn').value.trim() || me.name; me.phone = $('#dp').value; setUsers(all); renderAuthSlot(); toast('Dados salvos.'); };
    const fs = $('.senha'); if (fs) { bindPwToggle(fs); fs.onsubmit = async (e) => {
      e.preventDefault(); const err = $('.form-error', fs);
      if (!(await checkLogin(u.email, $('#sa').value))) { err.textContent = 'A senha atual está incorreta.'; return; }
      const prob = passwordProblem($('#sn').value); if (prob) { err.textContent = prob; return; }
      const all = getUsers(), me = all.find((x) => x.id === u.id); me.salt = newSalt(); me.passHash = await hashPassword($('#sn').value, me.salt); setUsers(all);
      fs.reset(); err.textContent = ''; toast('Senha alterada.'); }; }
  };

  /* ================= Fotógrafos: vitrine, convite e cadastro ================= */
  const phCover = (u, w, h) => { const ev = allEvents().find((e) => e.owner === u.id && e.visible && coverUrl(e, w, h)); return ev ? coverUrl(ev, w, h) : photoUrl(PHOTOS.show[0], w, h); };
  const pageLink = (u) => `${siteBase()}#/fotografo/${u.slug}`;

  views.fotografos = function () {
    const list = photographers().filter((u) => u.status === 'ativo');
    main.innerHTML = `<div class="wrap"><div class="page-title"><h1>Fotógrafos</h1><p>Cada fotógrafo tem a própria página, com todos os eventos que ele fotografou.</p></div>
      <div class="ph-list">${list.map((u) => { const n = allEvents().filter((e) => e.owner === u.id && e.visible).length;
        return `<a class="ph-card" href="#/fotografo/${u.slug}"><img src="${phCover(u, 560, 280)}" alt="" loading="lazy"><div><h2>${esc(u.brand)}</h2><p>${esc(u.bio || '')}</p>
          <span class="meta-line">${ICON.pin}<span>${esc(u.city)} – ${esc(u.uf)}</span></span><span class="meta-line">${ICON.events}<span>${n} ${n === 1 ? 'evento' : 'eventos'}</span></span></div></a>`; }).join('')}</div>
      <section class="sell-strip" style="margin:1rem 0 3rem"><div><h2>Quer aparecer aqui?</h2><p>Crie sua página e venda as fotos dos seus eventos.</p></div><a class="btn" href="#/para-fotografos">Quero vender minhas fotos</a></section></div>`;
  };

  views.fotografo = function ([slugId]) {
    const u = photographers().find((x) => x.slug === slugId), me = currentUser();
    const preview = u && me && (me.id === u.id || me.role === 'admin');
    if (!u || (u.status !== 'ativo' && !preview)) return views.notFound();
    const evs = allEvents().filter((e) => e.owner === u.id && e.visible);
    main.innerHTML = `<div class="wrap"><section class="ph-head" style="background-image:url('${phCover(u, 1400, 560)}')"><div><h1>${esc(u.brand)}</h1>
        <p>${esc(u.bio || '')}</p><span class="meta-line">${ICON.pin}<span>${esc(u.city)} – ${esc(u.uf)}</span></span></div></section>
      ${u.status !== 'ativo' ? '<p class="notice" style="margin-top:1rem">Prévia: esta página ainda não aparece para o público.</p>' : ''}
      <div class="toolbar"><span class="count">${evs.length} ${evs.length === 1 ? 'evento' : 'eventos'}</span></div>
      ${evs.length ? `<div class="cards" style="padding-bottom:2rem">${evs.map(eventCard).join('')}</div>` : '<div class="empty"><h2>Nenhum evento publicado ainda</h2><p>Os eventos deste fotógrafo aparecem aqui assim que forem publicados.</p></div>'}</div>`;
  };

  views['para-fotografos'] = function () {
    const rate = commission(), u = currentUser(), isPh = u && u.role === 'fotografo';
    const cta = isPh ? '<a class="btn" href="#/painel">Abrir meu painel</a>' : '<a class="btn" href="#/cadastro-fotografo">Criar minha página</a>';
    main.innerHTML = `<section class="finder-hero"><div class="wrap hero-in"><div><h1>Você fotografa. A Lens Hubb vende.</h1>
        <p class="lead">Hospede as fotos do seu evento numa página com a sua marca. Quem participou se encontra, paga e baixa sozinho.</p>
        <div class="cta-row">${cta}<a class="btn outline" href="#/fotografo/ana-prado">Ver uma página pronta</a></div></div>
        <div class="hero-shot"><img src="${photoUrl(PHOTOS.show[0], 800, 600)}" alt=""><span class="focus" style="inset:30% 28% 32% 28%"></span></div></div></section>
      <div class="wrap"><section class="calc"><div><h2>Quanto você recebe</h2>
          <p>Não tem mensalidade. A Lens Hubb fica com ${rate}% de cada venda, e o resto é seu. Mude os números e veja a conta.</p>
          <p>A empresa de pagamento também cobra a taxa dela, que varia com a forma de pagamento e o prazo, e não está nesta conta.</p></div>
        <div class="calc-box"><div class="row2"><div class="field"><label for="c1">Preço por foto (R$)</label><input id="c1" class="input" type="number" min="1" step="0.5" value="19.90"></div>
          <div class="field"><label for="c2">Fotos vendidas</label><input id="c2" class="input" type="number" min="1" step="1" value="100"></div></div>
          <div class="calc-lines" aria-live="polite"></div></div></section></div>
      <section class="how-strip ph-steps"><div class="wrap"><h2>Do clique à venda</h2><ol class="how-steps">
        <li><h3>Crie sua página</h3><p>Informe sua marca e sua cidade. A equipe da Lens Hubb confere o cadastro e libera sua página.</p></li>
        <li><h3>Envie as fotos do evento</h3><p>Defina o preço, coloque os números dos participantes e publique. A marca d'água entra sozinha, com o seu nome.</p></li>
        <li><h3>Divulgue e receba</h3><p>Mande o link para os participantes. Cada venda aparece no seu painel, já com o valor que é seu.</p></li></ol></div></section>
      <div class="wrap"><section class="rules" id="regras" style="padding-top:3rem"><h2>Regras para vender</h2><ul style="margin-top:1rem">
        <li>Só envie fotos feitas por você ou que você tenha autorização para vender.</li>
        <li>Combine com a organização do evento a permissão para fotografar e vender.</li>
        <li>Fotos de crianças pedem autorização dos responsáveis. Para festas e escolas, use a galeria privada com senha.</li>
        <li>Se alguém pedir para tirar uma foto do ar, retire. A Lens Hubb também pode remover eventos que descumpram as regras.</li></ul>
        <div class="cta-row">${cta}</div></section></div>`;
    const calc = () => { const g = Math.max(0, +$('#c1').value || 0) * Math.max(0, Math.floor(+$('#c2').value || 0)), f = g * rate / 100;
      $('.calc-lines').innerHTML = `<div><span>Total vendido</span><span>${brl(g)}</span></div><div><span>Comissão da Lens Hubb (${rate}%)</span><span>− ${brl(f)}</span></div><div class="tot"><span>Sua parte</span><output>${brl(g - f)}</output></div>`; };
    $('#c1').oninput = calc; $('#c2').oninput = calc; calc();
  };

  views['cadastro-fotografo'] = function () {
    const me = currentUser();
    if (me && me.role !== 'cliente') { location.replace(homeFor(me)); return; }
    main.innerHTML = authPage(`<form class="auth-form" novalidate>
        <h1>Crie sua página de vendas</h1><p class="sub">${me ? `Sua conta ${esc(me.email)} continua a mesma e passa a vender também.` : 'Grátis para começar. Você só paga comissão quando vende.'}</p>
        <div class="field"><label for="fb">Nome da sua marca</label><input id="fb" class="input" placeholder="Ex.: Ana Prado Fotografia" autocomplete="organization"><p class="hint url-hint">Este nome aparece na sua página e na marca d'água.</p></div>
        <div class="field"><label for="cn">Seu nome completo</label><input id="cn" class="input" autocomplete="name" value="${me ? esc(me.name) : ''}"></div>
        ${me ? '' : '<div class="field"><label for="ce">E-mail</label><input id="ce" class="input" type="email" autocomplete="email"></div>'}
        <div class="field"><label for="cp">Celular (WhatsApp)</label><input id="cp" class="input" inputmode="tel" autocomplete="tel" placeholder="(41) 99999-9999" value="${me ? esc(me.phone) : ''}"></div>
        <div class="row2" style="grid-template-columns:2fr 1fr"><div class="field"><label for="cc">Cidade</label><input id="cc" class="input" autocomplete="address-level2"></div><div class="field"><label for="cu">Estado</label><input id="cu" class="input" maxlength="2" placeholder="PR"></div></div>
        ${me ? '' : pwField('cs', 'Crie uma senha', 'new-password') + '<div class="pw-meter" aria-hidden="true"><span></span></div><p class="hint" style="margin-top:-.6rem">Mínimo de 8 caracteres, com letras e números.</p>'}
        <label class="check-line"><input type="checkbox" id="terms"> <span>As fotos que eu enviar são minhas ou tenho autorização para vender, e aceito as <a href="#/para-fotografos">regras para vender</a>.</span></label>
        <p class="form-error" aria-live="assertive"></p>
        <button class="btn block" type="submit">Criar minha página</button>
        ${me ? '' : '<p class="auth-foot">Já tem conta? <a href="#/entrar">Entrar</a></p>'}</form>`, 'Seu evento, sua marca, suas vendas.');
    bindPwToggle(main); if (!me) bindMeter($('#cs'), $('.pw-meter'));
    $('#cp').addEventListener('input', (e) => { e.target.value = maskPhone(e.target.value); });
    $('form', main).onsubmit = async (e) => {
      e.preventDefault(); const err = $('.form-error', main), fail = (t, id) => { err.textContent = t; if (id) $(id).focus(); };
      const brand = $('#fb').value.trim(), name = $('#cn').value.trim(), city = $('#cc').value.trim(), uf = $('#cu').value.trim().toUpperCase(), phone = $('#cp').value;
      if (brand.length < 3 || !slug(brand)) return fail('Digite o nome da sua marca.', '#fb');
      if (name.split(' ').filter(Boolean).length < 2) return fail('Digite seu nome e sobrenome.', '#cn');
      const em = me ? me.email : $('#ce').value.trim().toLowerCase();
      if (!validEmail(em)) return fail('Digite um e-mail válido.', '#ce');
      if (!me && getUsers().some((u) => u.email === em)) { err.innerHTML = 'Este e-mail já tem conta. <a href="#/entrar?volta=cadastro-fotografo">Entre</a> para vender com a mesma conta.'; return; }
      if (!city || !/^[A-Z]{2}$/.test(uf)) return fail('Digite a cidade e a sigla do estado, como PR.', city ? '#cu' : '#cc');
      if (!me) { const prob = passwordProblem($('#cs').value); if (prob) return fail(prob, '#cs'); }
      if (!$('#terms').checked) return fail('Para criar a página, aceite as regras para vender.');
      let sl = slug(brand), k = 2; while (photographers().some((u) => u.slug === sl)) sl = slug(brand) + '-' + k++;
      const extra = { brand, slug: sl, city, uf, bio: '', status: 'pendente', mp: false, price: 19.9, packPrice: 59.9 };
      if (me) { const all = getUsers(), x = all.find((y) => y.id === me.id); Object.assign(x, extra, { role: 'fotografo', name, phone }); setUsers(all); renderAuthSlot(); }
      else { const u = await makeUser({ name, email: em, phone, role: 'fotografo', extra }, $('#cs').value); setUsers(getUsers().concat(u)); setSession(u); }
      toast('Página criada! Já pode enviar seu primeiro evento.'); location.hash = '#/painel';
    };
  };

  /* ================= Painéis =================
     As telas são as mesmas para o dono da plataforma (#/admin) e para o fotógrafo (#/painel).
     O que muda é o que cada um enxerga: o fotógrafo só vê o que é dele. */
  function panelGuard(role) {
    const u = currentUser(), area = location.hash.startsWith('#/painel') ? 'fotografo' : 'admin';
    if (u && u.role === area && (!role || role === area)) return u;
    if (u && u.role === area) { location.replace(homeFor(u)); return null; }
    location.replace(area === 'fotografo' ? (u ? homeFor(u) === '#/conta' ? '#/cadastro-fotografo' : homeFor(u) : '#/entrar?volta=painel') : admins().length ? '#/admin/login' : '#/admin/primeiro-acesso');
    return null;
  }
  const isAdmin = (u) => u.role === 'admin';
  const base = (u) => isAdmin(u) ? '#/admin' : '#/painel';
  const scope = (u) => isAdmin(u) ? undefined : u.id;
  const myEvents = (u) => allEvents().filter((e) => isAdmin(u) || e.owner === u.id);
  const pickOwner = (o) => o.owner || (eventById(o.eventId) || {}).owner;
  const myOrders = (u) => getOrders().filter((o) => isAdmin(u) || (o.type === 'selecao' ? pickOwner(o) === u.id : linesOf(o, u.id).length));
  const brandOf = (id) => (getUsers().find((x) => x.id === id) || {}).brand || 'Fotógrafo removido';
  const evName = (o, u) => o.type === 'selecao' ? o.event : linesOf(o, scope(u)).map((i) => i.title).join(' e ');
  const evPhotos = (o, u) => o.type === 'selecao' ? listNums(o.photos) : linesOf(o, scope(u)).map((i) => listNums(i.nums)).join(' e ');
  const ADMIN_MENU = [['', 'Visão geral', 'home'], ['fotografos', 'Fotógrafos', 'camera'], ['eventos', 'Eventos', 'events'], ['pedidos', 'Vendas e pedidos', 'orders'], ['clientes', 'Clientes', 'users'],
    ['pagamentos', 'Comissão e pagamentos', 'card'], ['administradores', 'Administradores', 'shield'], ['lancamento', 'Colocar no ar', 'site']];
  const PHOTO_MENU = [['', 'Visão geral', 'home'], ['eventos', 'Meus eventos', 'events'], ['pedidos', 'Vendas e pedidos', 'orders'], ['clientes', 'Clientes', 'users'],
    ['galerias', 'Senhas de galerias', 'key'], ['recebimentos', 'Recebimentos', 'card'], ['pagina', 'Minha página', 'camera']];
  const LOGO = (small) => `<img src="assets/img/lenshubb-icone.svg" alt="" width="38" height="38"><span class="logo-text">Lens.<b>Hubb</b>${small ? `<small>${small}</small>` : ''}</span>`;

  function adminShell(active, title, subtitle, content) {
    const u = currentUser(), b = base(u);
    document.body.classList.add('admin-mode');
    const note = isAdmin(u) ? '' : u.status === 'pendente' ? '<div class="notice"><b>Sua página está em análise.</b> Você já pode criar eventos e enviar fotos. Eles aparecem para o público quando a Lens Hubb aprovar o cadastro.</div>'
      : u.status === 'bloqueado' ? '<div class="notice bad"><b>Sua página está bloqueada.</b> Seus eventos não aparecem no site. Fale com a equipe da Lens Hubb para resolver.</div>' : '';
    main.innerHTML = `<div class="admin"><aside class="admin-side">
        <a class="logo" href="${b}">${LOGO(isAdmin(u) ? 'Administração' : 'Painel do fotógrafo')}</a>
        ${(isAdmin(u) ? ADMIN_MENU : PHOTO_MENU).map(([k, l, ic]) => `<a href="${b}${k ? '/' + k : ''}" ${k === active ? 'aria-current="page"' : ''}>${ICON[ic]}${l}</a>`).join('')}
        <span class="grow"></span>
        <a href="#/">${ICON.site}Ver o site</a><button class="admin-out">${ICON.out}Sair</button></aside>
      <div class="admin-main"><div class="admin-top"><div><h1>${title}</h1>${subtitle ? `<p>${subtitle}</p>` : ''}</div>
        <span class="admin-user"><span class="avatar">${esc(initials(u.brand || u.name))}</span>${esc(u.brand || u.name)}</span></div>${note}${content}</div></div>`;
    $('.admin-out').onclick = () => { setSession(null); toast('Você saiu do painel.'); location.hash = isAdmin(u) ? '#/admin/login' : '#/entrar'; };
    // No celular o menu vira uma faixa horizontal: rola até a página atual
    const side = $('.admin-side'), cur = $('.admin-side a[aria-current]');
    if (side && cur && side.scrollWidth > side.clientWidth) side.scrollLeft = cur.offsetLeft - (side.clientWidth - cur.offsetWidth) / 2;
    labelTables();
  }
  // Copia o título de cada coluna para as células, para as tabelas virarem cartões no celular
  function labelTables() {
    $$('table.data', main).forEach((t) => {
      const heads = $$('thead th', t).map((th) => th.textContent.trim());
      $$('tbody tr', t).forEach((tr) => [...tr.children].forEach((td, i) => { if (!td.hasAttribute('data-label')) td.setAttribute('data-label', heads[i] || ''); }));
    });
  }
  const statusLabel = { novo: 'Novo', pago: 'Paga', entregue: 'Entregue', atendido: 'Atendido' };
  const phStatus = { ativo: 'Ativo', pendente: 'Em análise', bloqueado: 'Bloqueado' };
  const table = (heads, rows) => `<div class="table-wrap"><table class="data"><thead><tr>${heads.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
  const saveUser = (id, patch) => { const all = getUsers(); Object.assign(all.find((x) => x.id === id), patch); setUsers(all); };
  function orderText(o, u) {
    return o.type === 'selecao' ? `Olá! ${o.person} selecionou as fotos ${listNums(o.photos)} (${o.event}).${o.message ? `\nRecado: ${o.message}` : ''}`
      : `Nova venda: ${o.person} comprou as fotos ${evPhotos(o, u)} (${evName(o, u)}) por ${brl(money([o], scope(u)).gross)} via ${o.payment}.`;
  }

  // ---------- Entrada da administração ----------
  views['admin/login'] = function () {
    if (!admins().length) { location.replace('#/admin/primeiro-acesso'); return; }
    const u = currentUser(); if (u && u.role === 'admin') { location.replace('#/admin'); return; }
    document.body.classList.add('admin-mode');
    main.innerHTML = `<section class="admin-login"><form class="auth-form" novalidate><a class="logo" href="#/">${LOGO()}</a>
        <h1>Administração</h1><p class="sub">Área da equipe da Lens Hubb. Fotógrafos e clientes entram por <a href="#/entrar" style="color:var(--accent);font-weight:600">Entrar</a>.</p>
        <div class="field"><label for="ae">E-mail</label><input id="ae" class="input" type="email" autocomplete="username"></div>
        ${pwField('ap', 'Senha', 'current-password')}
        <p class="form-error" aria-live="assertive"></p>
        <button class="btn block" type="submit">Entrar no painel</button>
        <p class="demo-hint">Conta de teste: <code>admin@exemplo.com</code> / <code>lenshubb2026</code> <button type="button" class="link-btn fill">preencher</button></p>
        <p class="auth-foot"><a href="#/recuperar">Esqueci minha senha</a><br><a href="#/">Voltar ao site</a></p></form></section>`;
    bindPwToggle(main);
    $('.fill').onclick = () => { $('#ae').value = 'admin@exemplo.com'; $('#ap').value = 'lenshubb2026'; };
    $('form', main).onsubmit = async (e) => {
      e.preventDefault(); const err = $('.form-error', main), u2 = await checkLogin($('#ae').value, $('#ap').value);
      if (!u2) { err.textContent = 'E-mail ou senha incorretos.'; return; }
      if (u2.role !== 'admin') { err.textContent = 'Esta conta não é da administração. Use a página “Entrar” do site.'; return; }
      setSession(u2); location.hash = '#/admin';
    };
  };
  views['admin/primeiro-acesso'] = function () {
    if (admins().length) { location.replace('#/admin/login'); return; }
    document.body.classList.add('admin-mode');
    main.innerHTML = `<section class="admin-login"><form class="auth-form" novalidate style="max-width:460px"><a class="logo" href="#/">${LOGO()}</a>
        <h1>Crie seu login de administrador</h1><p class="sub">Esta tela aparece uma vez só, enquanto o site não tem nenhum administrador.</p>
        <div class="field"><label for="fn">Seu nome</label><input id="fn" class="input" autocomplete="name"></div>
        <div class="field"><label for="fe">E-mail</label><input id="fe" class="input" type="email" autocomplete="email"></div>
        ${pwField('fp', 'Senha', 'new-password')}<div class="pw-meter" aria-hidden="true"><span></span></div>${pwField('fp2', 'Repita a senha', 'new-password')}
        <p class="form-error" aria-live="assertive"></p><button class="btn block" type="submit">Criar administrador e entrar</button></form></section>`;
    bindPwToggle(main); bindMeter($('#fp'), $('.pw-meter'));
    $('form', main).onsubmit = async (e) => {
      e.preventDefault(); const err = $('.form-error', main), name = $('#fn').value.trim(), em = $('#fe').value.trim().toLowerCase(), pw = $('#fp').value;
      if (!name) { err.textContent = 'Digite seu nome.'; return; }
      if (!validEmail(em)) { err.textContent = 'Digite um e-mail válido.'; return; }
      if (getUsers().some((x) => x.email === em)) { err.textContent = 'Este e-mail já é usado por outra conta. Use um e-mail diferente.'; return; }
      const prob = passwordProblem(pw); if (prob) { err.textContent = prob; return; }
      if (pw !== $('#fp2').value) { err.textContent = 'As senhas não são iguais.'; return; }
      const u = await makeUser({ name, email: em, role: 'admin' }, pw); setUsers(getUsers().concat(u)); setSession(u);
      toast('Administrador criado.'); location.hash = '#/admin';
    };
  };

  // ---------- Visão geral ----------
  views.admin = function () {
    const u = panelGuard(); if (!u) return;
    const adm = isAdmin(u), b = base(u), orders = myOrders(u), sales = orders.filter((o) => o.type === 'venda'), m = money(sales, scope(u));
    const key = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i);
      return { label: d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', ''), v: money(sales.filter((o) => key(new Date(o.date)) === key(d)), scope(u)).gross }; });
    const max = Math.max(...days.map((d) => d.v), 1);
    const waiting = photographers().filter((p) => p.status === 'pendente'), picks = orders.filter((o) => o.status === 'novo').length;
    const stats = adm ? [['Vendas no site', brl(m.gross)], [`Comissão da Lens Hubb`, brl(m.fee)], ['Fotógrafos ativos', photographers().filter((p) => p.status === 'ativo').length], ['Aguardando aprovação', waiting.length]]
      : [['Total vendido', brl(m.gross)], ['Sua parte', brl(m.net)], ['Vendas', sales.length], ['Seleções para atender', picks]];
    const check = [[true, 'Criar sua página'], [u.status === 'ativo', 'Ter o cadastro aprovado pela Lens Hubb'], [!!u.bio, 'Contar quem você é em “Minha página”', '#/painel/pagina'], [u.mp, 'Conectar sua conta para receber', '#/painel/recebimentos'], [myEvents(u).length > 0, 'Publicar seu primeiro evento', '#/painel/eventos/novo']];
    const side = adm ? `<div class="panel"><div class="panel-head"><h2>Fotógrafos para aprovar</h2></div>${waiting.length ? waiting.map((p) => `<div style="display:flex;justify-content:space-between;gap:.8rem;align-items:center;padding:.5rem 0"><span><b>${esc(p.brand)}</b><br><span class="hint">${esc(p.city)} – ${esc(p.uf)}</span></span><a class="btn small" href="#/admin/fotografos">Analisar</a></div>`).join('') : '<p class="muted">Nenhum cadastro esperando.</p>'}</div>`
      : `<div class="panel"><div class="panel-head"><h2>Primeiros passos</h2></div><ol class="steps-list" style="list-style:none;padding:0">${check.map(([ok, t, href]) => `<li style="display:flex;gap:.5rem;align-items:start"><span class="status ${ok ? 'ativo' : 'pendente'}">${ok ? 'Feito' : 'A fazer'}</span>${href && !ok ? `<a href="${href}" style="color:var(--accent);font-weight:600">${t}</a>` : `<span>${t}</span>`}</li>`).join('')}</ol></div>`;
    adminShell('', `Olá, ${esc(firstName(adm ? u.name.replace(/^Administração.*/, 'equipe') : u.name))}`, adm ? 'Tudo o que acontece na plataforma.' : 'Suas vendas e seus eventos.', `
      <div class="stats">${stats.map(([l, v]) => `<div class="stat"><span>${l}</span><b>${v}</b></div>`).join('')}</div>
      <div class="two-col"><div class="panel"><div class="panel-head"><h2>Vendas dos últimos 7 dias</h2></div>
          <div class="bars">${days.map((d) => `<div title="${brl(d.v)}">${d.v ? `<span>${Math.round(d.v)}</span>` : ''}<i style="height:${d.v / max * 78}%;min-height:2px"></i><span>${d.label}</span></div>`).join('')}</div><p class="hint" style="margin-top:.6rem">Valores em reais.</p></div>${side}</div>
      <div class="panel" style="margin-top:1rem"><div class="panel-head"><h2>Últimas vendas e pedidos</h2><a class="btn small outline" href="${b}/pedidos">Ver todos</a></div>
        ${orders.length ? table(['Pedido', 'Cliente', 'Evento', 'Fotos', 'Valor', 'Situação'], orders.slice(0, 5).map((o) => `<tr><td><span><b>${o.id}</b><br><span class="hint">${fmtDateTime(o.date)}</span></span></td><td>${esc(o.person)}</td><td>${esc(evName(o, u))}</td><td>${evPhotos(o, u)}</td><td>${o.type === 'venda' ? brl(money([o], scope(u)).gross) : 'Seleção'}</td><td><span class="status ${o.status}">${statusLabel[o.status]}</span></td></tr>`))
          : '<div class="empty"><h2>Nenhuma venda ainda</h2><p>Publique um evento e mande o link para os participantes.</p></div>'}</div>`);
  };

  // ---------- Fotógrafos (administração) ----------
  views['admin/fotografos'] = function () {
    const u = panelGuard('admin'); if (!u) return;
    const order = { pendente: 0, ativo: 1, bloqueado: 2 }, list = photographers().sort((a, b) => order[a.status] - order[b.status] || a.brand.localeCompare(b.brand));
    adminShell('fotografos', 'Fotógrafos', 'Aprove novos cadastros e acompanhe quanto cada um vende.', `<div class="panel">
      ${table(['Fotógrafo', 'Contato', 'Eventos', 'Vendeu', 'Comissão', 'Recebimento', 'Situação', 'Ações'], list.map((p) => { const m = money(getOrders(), p.id);
        return `<tr><td><span><b>${esc(p.brand)}</b><br><span class="hint">${esc(p.name)}, ${esc(p.city)} – ${esc(p.uf)}</span></span></td><td><span>${esc(p.email)}<br><span class="hint">${esc(p.phone || '')}</span></span></td>
          <td>${allEvents().filter((e) => e.owner === p.id).length}</td><td>${brl(m.gross)}</td><td>${brl(m.fee)}</td><td>${p.mp ? 'Conectado' : 'Falta conectar'}</td><td><span class="status ${p.status}">${phStatus[p.status]}</span></td>
          <td class="actions-cell">${p.status === 'ativo' ? '' : `<button class="btn small" data-st="${p.id}|ativo">${p.status === 'pendente' ? 'Aprovar' : 'Desbloquear'}</button>`}<a class="btn small outline" href="#/fotografo/${p.slug}">Ver página</a>${p.status === 'bloqueado' ? '' : `<button class="btn small outline" data-st="${p.id}|bloqueado">${p.status === 'pendente' ? 'Recusar' : 'Bloquear'}</button>`}</td></tr>`; }))}</div>`);
    $$('[data-st]', main).forEach((b) => b.onclick = () => { const [id, st] = b.dataset.st.split('|'), p = photographers().find((x) => x.id === id);
      if (st === 'bloqueado' && !confirm(`Bloquear ${p.brand}? Os eventos dele saem do ar até você desbloquear.`)) return;
      saveUser(id, { status: st }); views['admin/fotografos'](); toast(st === 'ativo' ? `${p.brand} já aparece no site.` : `${p.brand} foi bloqueado.`); });
  };

  // ---------- Eventos ----------
  let evFilter = 'todos';
  const soldIn = (id) => getOrders().some((o) => (o.items || []).some((i) => i.ev === id));
  views['admin/eventos'] = function () {
    const u = panelGuard(); if (!u) return; const adm = isAdmin(u);
    const evs = myEvents(u).filter((e) => evFilter === 'todos' || e.type === evFilter);
    const state = (e) => e.removed ? ['bloqueado', 'Removido pela Lens Hubb'] : e.hidden ? ['', 'Oculto'] : e.visible ? ['publicado', 'Publicado'] : ['pendente', 'Aguardando aprovação'];
    adminShell('eventos', adm ? 'Eventos' : 'Meus eventos', adm ? 'Todos os eventos dos fotógrafos. Remova do ar o que descumprir as regras.' : 'Crie eventos, envie as fotos e divulgue o link.', `
      <div class="panel"><div class="panel-head"><div class="seg" role="group" aria-label="Filtrar">${[['todos', 'Todos'], ['publico', 'À venda'], ['privado', 'Galerias privadas']].map(([k, l]) => `<button data-f="${k}" aria-pressed="${evFilter === k}">${l}</button>`).join('')}</div>
        ${adm ? '' : '<a class="btn" href="#/painel/eventos/novo">Criar evento</a>'}</div>
      ${evs.length ? table(['', 'Evento', ...(adm ? ['Fotógrafo'] : []), 'Data', 'Fotos', 'Preço', 'Situação', 'Ações'], evs.map((e) => `<tr><td><img class="thumb" src="${coverUrl(e, 104, 76)}" alt=""></td><td><span><b>${esc(e.title)}</b><br><span class="hint">${esc(e.city)} – ${esc(e.uf)}, ${e.type === 'privado' ? 'galeria privada' : esc(e.category)}</span></span></td>
        ${adm ? `<td>${esc(e.ownerName)}</td>` : ''}<td>${fmtDay(e.date + 'T12:00:00')}</td><td>${e.type === 'privado' ? getPeople().filter((p) => p.event === e.id).length + ' clientes' : (e.photos || []).length}</td><td>${e.type === 'privado' ? '—' : brl(e.price)}</td>
        <td><span class="status ${state(e)[0]}">${state(e)[1]}</span></td><td class="actions-cell"><a class="btn small outline" href="#/evento/${e.id}">Ver</a>
        ${adm ? `<button class="btn small outline" data-rem="${e.id}">${e.removed ? 'Devolver ao ar' : 'Remover do ar'}</button>`
          : `<button class="btn small outline" data-link="${e.id}">Copiar link</button><a class="btn small outline" href="#/painel/eventos/editar?id=${e.id}">Editar</a><button class="btn small outline" data-hide="${e.id}">${e.hidden ? 'Publicar' : 'Ocultar'}</button>${e.custom ? `<button class="btn small outline" data-del="${e.id}">Excluir</button>` : ''}`}</td></tr>`))
        : `<div class="empty"><h2>Nenhum evento aqui</h2><p>${adm ? 'Os eventos criados pelos fotógrafos aparecem nesta lista.' : 'Crie o primeiro evento e envie as fotos.'}</p></div>`}</div>`);
    const flip = (k, id) => { const h = store.get(k, []); store.set(k, h.includes(id) ? h.filter((x) => x !== id) : h.concat(id)); invalidateEvents(); views['admin/eventos'](); toast('Evento atualizado.'); };
    $$('[data-f]', main).forEach((b) => b.onclick = () => { evFilter = b.dataset.f; views['admin/eventos'](); });
    $$('[data-hide]', main).forEach((b) => b.onclick = () => flip('hidden', b.dataset.hide));
    $$('[data-rem]', main).forEach((b) => b.onclick = () => flip('removed', b.dataset.rem));
    $$('[data-link]', main).forEach((b) => b.onclick = () => shareLink(`${siteBase()}#/evento/${b.dataset.link}`, eventById(b.dataset.link).title));
    $$('[data-del]', main).forEach((b) => b.onclick = () => { const id = b.dataset.del;
      if (soldIn(id)) { toast('Este evento já tem vendas. Oculte em vez de excluir, para os clientes não perderem as fotos.'); return; }
      if (!confirm('Excluir este evento e as fotos enviadas? Isso não pode ser desfeito.')) return;
      store.set('customEvents', store.get('customEvents', []).filter((e) => e.id !== id)); store.set('people', getPeople().filter((p) => p.event !== id)); invalidateEvents(); views['admin/eventos'](); toast('Evento excluído.'); });
  };
  function shareLink(url, title) {
    if (navigator.clipboard) navigator.clipboard.writeText(url).catch(() => {});
    modal(`<h2>Link de “${esc(title)}”</h2><p class="muted">Mande no grupo do evento, no Instagram ou no WhatsApp.</p><input class="input" readonly value="${esc(url)}" onfocus="this.select()"><p class="hint">Nesta demonstração, eventos novos só abrem neste navegador.</p>`);
  }

  function shrinkImage(file) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => { const W = 720, H = 480, c = document.createElement('canvas'); c.width = W; c.height = H; drawCover(c.getContext('2d'), img, W, H); URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.72)); };
      img.onerror = rej; img.src = url;
    });
  }
  views['admin/eventos/novo'] = (params) => eventForm(params, null);
  views['admin/eventos/editar'] = (params, query) => eventForm(params, query.get('id'));
  function eventForm(params, id) {
    const u = panelGuard('fotografo'); if (!u) return;
    const ev = id ? eventById(id) : null; if (id && (!ev || ev.owner !== u.id)) return views.notFound();
    const v = ev || { type: 'publico', category: 'Corrida', price: u.price, packPrice: u.packPrice, uf: u.uf, title: '', date: '', place: '', city: '' };
    const uploads = ev && ev.custom ? ev.photosData.map((src, i) => ({ src, tags: (ev.tags || [])[i] || '' })) : [], canUpload = !ev || ev.custom, locked = !!ev && soldIn(ev.id);
    adminShell('eventos', ev ? 'Editar evento' : 'Criar evento', ev ? esc(ev.title) : 'Preencha os dados, envie as fotos e publique.', `
      <form class="panel ev-form" novalidate><div class="form-grid">
        <div class="field full"><label for="et">Nome do evento</label><input id="et" class="input" placeholder="Ex.: Corrida de Natal 2026" value="${esc(v.title)}"></div>
        <div class="field"><label for="etype">Como as fotos são entregues</label><select id="etype" class="input" ${ev ? 'disabled' : ''}><option value="publico">À venda para o público</option><option value="privado" ${v.type === 'privado' ? 'selected' : ''}>Galeria privada com senha</option></select></div>
        <div class="field"><label for="ecat">Categoria</label><select id="ecat" class="input">${CATEGORIES.map((c) => `<option ${c === v.category ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
        <div class="field"><label for="edate">Data</label><input id="edate" class="input" type="date" value="${v.date}"></div>
        <div class="field"><label for="eplace">Local</label><input id="eplace" class="input" placeholder="Ex.: Parque Barigui" value="${esc(v.place)}"></div>
        <div class="field"><label for="ecity">Cidade</label><input id="ecity" class="input" value="${esc(v.city)}"></div>
        <div class="field"><label for="euf">Estado</label><input id="euf" class="input" maxlength="2" value="${esc(v.uf)}"></div>
        <div class="field price-f"><label for="eprice">Preço por foto (R$)</label><input id="eprice" class="input" type="number" step="0.1" min="1" value="${v.price || u.price}"><p class="hint net-hint"></p></div>
        <div class="field price-f"><label for="epack">Preço do pacote, 4 fotos ou mais (R$)</label><input id="epack" class="input" type="number" step="0.1" min="1" value="${v.packPrice || u.packPrice}"></div>
        <div class="field full"><span class="label">Fotos do evento</span>${canUpload ? `
          <div class="upload" role="button" tabindex="0"><b>Clique para escolher as fotos</b> ou arraste aqui<br><span class="hint">Nesta demonstração cabem até 12 fotos, salvas só no seu navegador.</span></div>
          <input type="file" accept="image/*" multiple hidden><p class="hint">Embaixo de cada foto, escreva os números ou nomes de quem aparece, separados por vírgula. É assim que o participante encontra a foto.</p><div class="upload-previews"></div>`
          : '<p class="muted">As fotos deste evento são de exemplo e não podem ser trocadas. Crie um evento novo para testar o envio.</p>'}</div>
      </div><p class="form-error" aria-live="assertive" style="margin-top:1rem"></p>
      <div style="display:flex;gap:.6rem;margin-top:1rem;flex-wrap:wrap"><button class="btn" type="submit">${ev ? 'Salvar alterações' : 'Publicar evento'}</button><a class="btn outline" href="#/painel/eventos">Cancelar</a></div></form>`);
    const net = () => { const p = +$('#eprice').value || 0, r = commission(); $('.net-hint').textContent = `Você recebe ${brl(p * (1 - r / 100))} por foto, já sem a comissão de ${r}%.`; };
    $('#eprice').oninput = net; net();
    const prices = () => $$('.price-f', main).forEach((f) => { f.style.display = $('#etype').value === 'privado' ? 'none' : ''; }); $('#etype').onchange = prices; prices();
    if (canUpload) {
      const file = $('input[type=file]', main), up = $('.upload', main);
      const paint = () => { $('.upload-previews').innerHTML = uploads.map((p, i) => `<div class="up-item"><img src="${p.src}" alt="Foto ${i + 1}"><input class="input" data-tag="${i}" value="${esc(p.tags)}" placeholder="Ex.: 1287, Mariana" aria-label="Números ou nomes na foto ${i + 1}">${locked ? '' : `<button type="button" data-x="${i}" aria-label="Tirar foto ${i + 1}">×</button>`}</div>`).join('');
        $$('[data-tag]', main).forEach((t) => t.oninput = () => { uploads[+t.dataset.tag].tags = t.value; });
        $$('[data-x]', main).forEach((b) => b.onclick = () => { uploads.splice(+b.dataset.x, 1); paint(); }); };
      const add = async (files) => {
        const all = Array.from(files).filter((f) => f.type.startsWith('image/')), list = all.slice(0, Math.max(0, 12 - uploads.length)); let bad = 0;
        for (const f of list) { try { uploads.push({ src: await shrinkImage(f), tags: '' }); } catch (e) { bad++; } }
        paint(); toast(bad ? `${bad} arquivo(s) não puderam ser lidos. Use fotos JPG ou PNG.` : all.length > list.length ? 'A demonstração aceita até 12 fotos por evento.' : `${uploads.length} ${uploads.length === 1 ? 'foto pronta' : 'fotos prontas'}.`);
      };
      up.onclick = () => file.click(); up.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); file.click(); } };
      up.ondragover = (e) => { e.preventDefault(); up.classList.add('drag'); }; up.ondragleave = () => up.classList.remove('drag');
      up.ondrop = (e) => { e.preventDefault(); up.classList.remove('drag'); add(e.dataTransfer.files); };
      file.onchange = () => { add(file.files); file.value = ''; }; paint();
    }
    $('.ev-form').onsubmit = (e) => {
      e.preventDefault(); const err = $('.form-error', main), fail = (t, s) => { err.textContent = t; if (s) $(s).focus(); };
      const title = $('#et').value.trim(), type = $('#etype').value, price = +$('#eprice').value, packPrice = +$('#epack').value;
      if (title.length < 4) return fail('Digite o nome do evento.', '#et');
      if (!$('#edate').value) return fail('Escolha a data do evento.', '#edate');
      if (!$('#ecity').value.trim()) return fail('Digite a cidade.', '#ecity');
      if (type === 'publico' && !(price > 0)) return fail('Digite o preço por foto.', '#eprice');
      if (type === 'publico' && !(packPrice >= price)) return fail('O preço do pacote precisa ser igual ou maior que o de uma foto.', '#epack');
      if (canUpload && !uploads.length) return fail('Envie pelo menos 1 foto do evento.');
      const data = { title, category: $('#ecat').value, date: $('#edate').value, place: $('#eplace').value.trim() || $('#ecity').value.trim(), city: $('#ecity').value.trim(), uf: ($('#euf').value.trim() || u.uf).toUpperCase(), price, packPrice };
      if (ev && !ev.custom) { const ed = store.get('eventEdits', {}); ed[ev.id] = data; store.set('eventEdits', ed); }
      else {
        Object.assign(data, { indexed: uploads.length, photosData: uploads.map((p) => p.src), tags: uploads.map((p) => p.tags) });
        const list = store.get('customEvents', []), old = ev && list.find((x) => x.id === ev.id);
        if (old) Object.assign(old, data); else list.push(Object.assign({ id: slug(title) + '-' + Date.now().toString(36).slice(-4), owner: u.id, type }, data));
        try { store.set('customEvents', list); } catch (x) { return fail('O navegador ficou sem espaço para tantas fotos. Envie menos fotos: este limite é só da demonstração.'); }
      }
      invalidateEvents(); toast(ev ? 'Alterações salvas.' : u.status === 'ativo' ? 'Evento publicado!' : 'Evento salvo. Ele aparece quando seu cadastro for aprovado.');
      const made = store.get('customEvents', []).slice(-1)[0];
      location.hash = !ev && type === 'privado' ? '#/painel/galerias?evento=' + made.id : '#/painel/eventos';
    };
  }

  // ---------- Vendas e pedidos ----------
  let orderFilter = 'todos';
  views['admin/pedidos'] = function () {
    const u = panelGuard(); if (!u) return; const adm = isAdmin(u);
    const orders = myOrders(u).filter((o) => orderFilter === 'todos' || o.type === orderFilter);
    adminShell('pedidos', 'Vendas e pedidos', 'Compras feitas no site e seleções enviadas pelas galerias privadas.', `
      <div class="panel"><div class="panel-head"><div class="seg" role="group" aria-label="Filtrar">${[['todos', 'Todos'], ['venda', 'Vendas'], ['selecao', 'Seleções']].map(([k, l]) => `<button data-f="${k}" aria-pressed="${orderFilter === k}">${l}</button>`).join('')}</div></div>
      ${orders.length ? table(['Pedido', 'Cliente', 'Evento', 'Fotos', 'Valor', adm ? 'Comissão' : 'Sua parte', 'Situação', 'Ações'], orders.map((o) => { const m = money([o], scope(u)), sale = o.type === 'venda';
        const who = sale ? [...new Set(linesOf(o).map((i) => brandOf(i.owner)))].join(' e ') : brandOf(pickOwner(o));
        return `<tr><td><span><b>${o.id}</b><br><span class="hint">${fmtDateTime(o.date)}</span></span></td><td><span>${esc(o.person)}${o.message ? `<br><span class="hint">“${esc(o.message)}”</span>` : ''}</span></td><td><span>${esc(evName(o, u))}${adm ? `<br><span class="hint">${esc(who)}</span>` : ''}</span></td>
          <td>${evPhotos(o, u)}</td><td>${sale ? `<span>${brl(m.gross)}<br><span class="hint">${esc(o.payment)}</span></span>` : 'Seleção'}</td><td>${sale ? brl(adm ? m.fee : m.net) : '—'}</td><td><span class="status ${o.status}">${statusLabel[o.status]}</span></td>
          <td class="actions-cell"><button class="btn small outline" data-wa="${o.id}">Ver aviso</button>${!adm && o.status === 'novo' ? `<button class="btn small" data-done="${o.id}">Marcar atendido</button>` : ''}</td></tr>`; }))
        : '<div class="empty"><h2>Nenhum pedido aqui</h2><p>Quando alguém comprar ou enviar uma seleção, o pedido aparece nesta lista.</p></div>'}</div>`);
    $$('[data-f]', main).forEach((b) => b.onclick = () => { orderFilter = b.dataset.f; views['admin/pedidos'](); });
    $$('[data-wa]', main).forEach((b) => b.onclick = () => modal(`<h2>Aviso enviado ao fotógrafo</h2><p class="muted">Na versão real, esta mensagem chega por WhatsApp ou e-mail.</p><div class="wa"><div class="bubble">${esc(orderText(getOrders().find((o) => o.id === b.dataset.wa), u))}</div></div>`));
    $$('[data-done]', main).forEach((b) => b.onclick = () => { const all = getOrders(), o = all.find((x) => x.id === b.dataset.done); o.status = 'atendido'; store.set('orders', all); views['admin/pedidos'](); toast(`Pedido ${o.id} atendido.`); });
  };

  // ---------- Clientes ----------
  views['admin/clientes'] = function () {
    const u = panelGuard(); if (!u) return; const adm = isAdmin(u), map = new Map();
    if (adm) getUsers().filter((x) => x.role === 'cliente').forEach((c) => map.set(c.email, { name: c.name, email: c.email, orders: [] }));
    myOrders(u).filter((o) => o.type === 'venda').forEach((o) => { if (!map.has(o.email)) map.set(o.email, { name: o.person, email: o.email, orders: [] }); map.get(o.email).orders.push(o); });
    const list = [...map.values()];
    adminShell('clientes', 'Clientes', adm ? 'Quem tem conta ou já comprou no site.' : 'Quem já comprou fotos dos seus eventos.', `<div class="panel">
      ${list.length ? table(['Nome', 'E-mail', 'Compras', 'Total'], list.map((c) => `<tr><td><b>${esc(c.name)}</b></td><td>${esc(c.email)}</td><td>${c.orders.length}</td><td>${brl(money(c.orders, scope(u)).gross)}</td></tr>`)) : '<div class="empty"><h2>Nenhum cliente ainda</h2><p>Quem comprar suas fotos aparece aqui.</p></div>'}
      <p class="hint" style="margin-top:.9rem">Use esses dados só para falar sobre a compra. Para mandar propaganda, peça autorização (LGPD).</p></div>`);
  };

  // ---------- Senhas de galerias (fotógrafo) ----------
  views['admin/galerias'] = function (params, query) {
    const u = panelGuard('fotografo'); if (!u) return;
    const priv = myEvents(u).filter((e) => e.type === 'privado'), people = getPeople().filter((p) => priv.some((e) => e.id === p.event)), pre = query.get('evento') || '';
    adminShell('galerias', 'Senhas de galerias privadas', 'Cada cliente de casamento, formatura ou festa recebe uma senha para ver e escolher as fotos.', priv.length ? `
      <div class="two-col"><div class="panel"><div class="panel-head"><h2>Clientes com galeria</h2></div>
          ${people.length ? table(['Cliente', 'Evento', 'Fotos', 'Senha', 'Ações'], people.map((p) => `<tr><td><b>${esc(p.name)}</b></td><td>${esc(eventById(p.event).title)}</td><td>${personPhotos(p).length}</td>
            <td><span><code class="pw" data-pw="${esc(p.password)}">••••••</code> <button class="link-btn show-pw" style="font-size:13px">mostrar</button></span></td>
            <td class="actions-cell"><button class="btn small outline" data-msg="${p.id}">Mensagem</button><button class="btn small outline" data-rmp="${p.id}">Remover</button></td></tr>`)) : '<p class="muted">Nenhum cliente ainda. Crie a primeira senha ao lado.</p>'}</div>
        <form class="panel new-person" style="margin-top:0" novalidate><div class="panel-head"><h2>Nova senha de cliente</h2></div><div style="display:grid;gap:.9rem">
          <div class="field"><label for="gn">Nome do cliente</label><input id="gn" class="input" placeholder="Ex.: Laura Andrade"></div>
          <div class="field"><label for="ge">Evento</label><select id="ge" class="input">${priv.map((e) => `<option value="${e.id}" ${e.id === pre ? 'selected' : ''}>${esc(e.title)}</option>`).join('')}</select></div>
          <div class="field"><label for="gp">Senha</label><div style="display:flex;gap:.5rem"><input id="gp" class="input"><button type="button" class="btn outline gen">Gerar</button></div></div>
          <p class="form-error" aria-live="assertive"></p><button class="btn" type="submit">Criar e copiar mensagem</button></div></form></div>`
      : '<div class="panel"><div class="empty"><h2>Você ainda não tem galeria privada</h2><p>Crie um evento e escolha “Galeria privada com senha”.</p><a class="btn" href="#/painel/eventos/novo">Criar evento</a></div></div>');
    if (!priv.length) return;
    const gen = () => { const w = ['sol', 'mar', 'flor', 'luz', 'rio', 'ceu', 'lua']; $('#gp').value = w[Math.floor(Math.random() * w.length)] + (1000 + Math.floor(Math.random() * 9000)); };
    $('.gen').onclick = gen; gen();
    const showMsg = (p) => { const t = `Olá, ${firstName(p.name)}! Suas fotos de “${eventById(p.event).title}” já estão disponíveis.\nAcesse: ${siteBase()}#/acesso/${p.id}\nSenha: ${p.password}\nEscolha suas favoritas e clique em “Enviar ao fotógrafo”.`;
      if (navigator.clipboard) navigator.clipboard.writeText(t).catch(() => {}); modal(`<h2>Mensagem para ${esc(p.name)}</h2><p class="muted">Copie e cole no WhatsApp do cliente.</p><div class="wa"><div class="bubble">${esc(t)}</div></div>`); };
    $$('.show-pw', main).forEach((b) => b.onclick = () => { const c = b.previousElementSibling, shown = c.textContent !== '••••••'; c.textContent = shown ? '••••••' : c.dataset.pw; b.textContent = shown ? 'mostrar' : 'ocultar'; });
    $$('[data-msg]', main).forEach((b) => b.onclick = () => showMsg(getPeople().find((p) => p.id === b.dataset.msg)));
    $$('[data-rmp]', main).forEach((b) => b.onclick = () => { if (!confirm('Remover o acesso deste cliente à galeria?')) return; store.set('people', getPeople().filter((p) => p.id !== b.dataset.rmp)); views['admin/galerias'](params, query); toast('Acesso removido.'); });
    $('.new-person').onsubmit = (e) => {
      e.preventDefault(); const err = $('.form-error', main), name = $('#gn').value.trim(), evId = $('#ge').value, pw = $('#gp').value.trim();
      if (name.length < 3) { err.textContent = 'Digite o nome do cliente.'; return; }
      if (pw.length < 4) { err.textContent = 'A senha precisa ter pelo menos 4 caracteres.'; return; }
      const ev = eventById(evId), p = { id: (slug(name) || 'cliente') + '-' + Date.now().toString(36).slice(-4), name, event: evId, password: pw, count: 20, offset: Math.floor(Math.random() * 8), pool: ev.custom ? 'custom:' + ev.id : ev.pool };
      store.set('people', getPeople().concat(p)); views['admin/galerias'](params, query); showMsg(p);
    };
  };

  // ---------- Recebimentos (fotógrafo) ----------
  views['admin/recebimentos'] = function () {
    const u = panelGuard('fotografo'); if (!u) return;
    const sales = myOrders(u).filter((o) => o.type === 'venda'), m = money(sales, u.id);
    adminShell('recebimentos', 'Recebimentos', 'Quanto você vendeu, a comissão e a sua parte.', `
      <div class="stats" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr))"><div class="stat"><span>Total vendido</span><b>${brl(m.gross)}</b></div><div class="stat"><span>Comissão da Lens Hubb</span><b>${brl(m.fee)}</b></div><div class="stat"><span>Sua parte</span><b style="color:var(--accent)">${brl(m.net)}</b></div></div>
      <div class="panel"><div class="panel-head"><div class="conn"><span class="logo-box" style="background:#009EE3">Mercado<br>Pago</span><div><h2>Sua conta para receber</h2><p class="hint">Pix e cartão caem direto na sua conta do Mercado Pago.</p></div></div><span class="status ${u.mp ? 'conectado' : 'pendente'}">${u.mp ? 'Conectada (simulação)' : 'Falta conectar'}</span></div>
        <p style="margin-bottom:1rem">A cada venda, o valor é dividido na hora: a sua parte vai para a sua conta e a comissão vai para a Lens Hubb. A taxa do Mercado Pago é cobrada à parte.</p>
        <button class="btn ${u.mp ? 'outline' : ''} mp">${u.mp ? 'Desconectar' : 'Conectar Mercado Pago (simulação)'}</button></div>
      <form class="panel price-form" novalidate><div class="panel-head"><h2>Seus preços padrão</h2></div><div class="form-grid"><div class="field"><label for="dp1">Preço por foto (R$)</label><input id="dp1" class="input" type="number" min="1" step="0.1" value="${u.price}"></div><div class="field"><label for="dp2">Pacote, 4 fotos ou mais (R$)</label><input id="dp2" class="input" type="number" min="1" step="0.1" value="${u.packPrice}"></div></div>
        <p class="hint" style="margin-top:.6rem">Valem para os próximos eventos. Os que já existem você muda em “Editar”.</p><button class="btn" style="margin-top:1rem" type="submit">Salvar preços</button></form>
      <div class="panel"><div class="panel-head"><h2>Venda por venda</h2></div>${sales.length ? table(['Venda', 'Evento', 'Valor', 'Comissão', 'Sua parte'], sales.map((o) => { const x = money([o], u.id); return `<tr><td><span><b>${o.id}</b><br><span class="hint">${fmtDateTime(o.date)}, ${esc(o.payment)}</span></span></td><td>${esc(evName(o, u))}</td><td>${brl(x.gross)}</td><td>− ${brl(x.fee)}</td><td><b>${brl(x.net)}</b></td></tr>`; })) : '<p class="muted">Suas vendas aparecem aqui.</p>'}</div>`);
    $('.mp').onclick = () => { saveUser(u.id, { mp: !u.mp }); views['admin/recebimentos'](); toast(u.mp ? 'Conta desconectada.' : 'Conta conectada (simulação).'); };
    $('.price-form').onsubmit = (e) => { e.preventDefault(); const p = +$('#dp1').value, k = +$('#dp2').value; if (!(p > 0) || k < p) { toast('Confira os preços: o pacote precisa ser igual ou maior que o de uma foto.'); return; } saveUser(u.id, { price: p, packPrice: k }); toast('Preços salvos.'); };
  };

  // ---------- Minha página (fotógrafo) ----------
  views['admin/pagina'] = function () {
    const u = panelGuard('fotografo'); if (!u) return;
    adminShell('pagina', 'Minha página', 'O que o público vê sobre você.', `
      <div class="panel"><div class="panel-head"><h2>Seu link</h2><a class="btn small outline" href="#/fotografo/${u.slug}">Ver minha página</a></div><div class="copy-line"><input class="input" readonly value="${esc(pageLink(u))}" aria-label="Link da sua página"><button class="btn cp">Copiar</button></div><p class="hint" style="margin-top:.5rem">Coloque este link na bio do seu Instagram.</p></div>
      <form class="panel pg" novalidate><div class="form-grid"><div class="field full"><label for="pb">Nome da marca</label><input id="pb" class="input" value="${esc(u.brand)}"><p class="hint">Também aparece na marca d'água das suas fotos.</p></div>
        <div class="field full"><label for="pd">Apresentação</label><textarea id="pd" class="input" maxlength="160" placeholder="Ex.: Corridas de rua e formaturas em Curitiba.">${esc(u.bio || '')}</textarea></div>
        <div class="field"><label for="pc">Cidade</label><input id="pc" class="input" value="${esc(u.city)}"></div><div class="field"><label for="pu">Estado</label><input id="pu" class="input" maxlength="2" value="${esc(u.uf)}"></div></div>
        <p class="form-error" aria-live="assertive" style="margin-top:.8rem"></p><button class="btn" type="submit">Salvar página</button></form>`);
    $('.cp').onclick = () => { const i = $('.copy-line input'); i.select(); if (navigator.clipboard) navigator.clipboard.writeText(i.value).then(() => toast('Link copiado.'), () => toast('Selecionado. Use Ctrl+C para copiar.')); };
    $('.pg').onsubmit = (e) => { e.preventDefault(); const brand = $('#pb').value.trim(), city = $('#pc').value.trim(), uf = $('#pu').value.trim().toUpperCase();
      if (brand.length < 3 || !city || !/^[A-Z]{2}$/.test(uf)) { $('.form-error', main).textContent = 'Preencha a marca, a cidade e a sigla do estado.'; return; }
      saveUser(u.id, { brand, city, uf, bio: $('#pd').value.trim() }); views['admin/pagina'](); toast('Página salva.'); };
  };

  // ---------- Comissão e pagamentos (administração) ----------
  views['admin/pagamentos'] = function () {
    const u = panelGuard('admin'); if (!u) return; const st = settings(), m = money(getOrders());
    adminShell('pagamentos', 'Comissão e pagamentos', 'Quanto a Lens Hubb ganha e como o dinheiro é dividido.', `
      <div class="two-col"><form class="panel cm" novalidate><div class="panel-head"><h2>Sua comissão</h2></div><div class="field" style="max-width:220px"><label for="cr">Porcentagem por venda (%)</label><input id="cr" class="input" type="number" min="0" max="50" step="0.5" value="${st.commission}"></div>
          <p class="hint" style="margin:.6rem 0 1rem">Vale para as próximas vendas. As antigas mantêm a comissão do dia da compra.</p><p class="form-error" aria-live="assertive"></p><button class="btn" type="submit">Salvar comissão</button></form>
        <div class="panel" style="margin-top:0"><div class="panel-head"><h2>Até agora</h2></div><div class="calc-lines" style="border:0;padding:0"><div><span>Vendido no site</span><span>${brl(m.gross)}</span></div><div><span>Parte dos fotógrafos</span><span>${brl(m.net)}</span></div><div class="tot"><span>Comissão da Lens Hubb</span><span style="color:var(--accent)">${brl(m.fee)}</span></div></div></div></div>
      <div class="panel" style="margin-top:1rem"><div class="panel-head"><div class="conn"><span class="logo-box" style="background:#009EE3">Mercado<br>Pago</span><div><h2>Conta da Lens Hubb no Mercado Pago</h2><p class="hint">Recebe a comissão e faz a divisão de cada venda.</p></div></div><span class="status ${st.mpConnected ? 'conectado' : 'pendente'}">${st.mpConnected ? 'Conectada (simulação)' : 'Falta conectar'}</span></div>
        <button class="btn ${st.mpConnected ? 'outline' : ''} mp">${st.mpConnected ? 'Desconectar' : 'Conectar Mercado Pago (simulação)'}</button>
        <h3 style="font-size:1rem;margin:1.3rem 0 .5rem">Como vai funcionar de verdade</h3><ol class="steps-list"><li>Você cria uma aplicação no portal de desenvolvedores do Mercado Pago, com divisão de pagamentos (marketplace).</li><li>Cada fotógrafo conecta a conta dele por um botão, sem passar senha para você.</li><li>Na venda, o Mercado Pago manda a parte do fotógrafo para ele e a comissão para você.</li><li>Assim o dinheiro dos fotógrafos não passa pela sua conta. Confirme a parte fiscal com um contador.</li></ol></div>`);
    $('.cm').onsubmit = (e) => { e.preventDefault(); const v = $('#cr').value === '' ? NaN : +$('#cr').value; if (!(v >= 0 && v <= 50)) { $('.form-error', main).textContent = 'Digite um número de 0 a 50.'; return; } store.set('settings', Object.assign(settings(), { commission: v })); toast(`Comissão de ${v}% salva.`); };
    $('.mp').onclick = () => { store.set('settings', Object.assign(settings(), { mpConnected: !st.mpConnected })); views['admin/pagamentos'](); toast('Atualizado (simulação).'); };
  };

  views['admin/administradores'] = function (params) {
    const u = panelGuard('admin'); if (!u) return; const list = admins();
    adminShell('administradores', 'Administradores', 'Quem pode entrar nesta área.', `<div class="two-col"><div class="panel">
        ${table(['Nome', 'E-mail', 'Criado em', ''], list.map((a) => `<tr><td><b>${esc(a.name)}</b></td><td>${esc(a.email)}</td><td>${fmtDay(a.createdAt)}</td><td>${a.id !== u.id ? `<button class="btn small outline" data-rma="${a.id}">Remover</button>` : '<span class="status ativo">você</span>'}</td></tr>`))}
        <p class="hint" style="margin-top:1rem">Para trocar sua senha, vá em <a href="#/conta?aba=senha" style="color:var(--accent)">Alterar senha</a>.</p></div>
      <form class="panel new-admin" style="margin-top:0" novalidate><div class="panel-head"><h2>Adicionar administrador</h2></div><div style="display:grid;gap:.9rem"><div class="field"><label for="an">Nome</label><input id="an" class="input"></div><div class="field"><label for="ae2">E-mail</label><input id="ae2" class="input" type="email"></div>
        ${pwField('ap2', 'Senha provisória', 'new-password')}<p class="form-error" aria-live="assertive"></p><button class="btn" type="submit">Adicionar administrador</button></div></form></div>`);
    bindPwToggle(main);
    $$('[data-rma]', main).forEach((b) => b.onclick = () => { if (!confirm('Remover este administrador? Ele perde o acesso ao painel.')) return; setUsers(getUsers().filter((x) => x.id !== b.dataset.rma)); views['admin/administradores'](params); toast('Administrador removido.'); });
    $('.new-admin').onsubmit = async (e) => {
      e.preventDefault(); const err = $('.form-error', main), name = $('#an').value.trim(), em = $('#ae2').value.trim().toLowerCase(), pw = $('#ap2').value;
      if (!name) { err.textContent = 'Digite o nome.'; return; } if (!validEmail(em)) { err.textContent = 'Digite um e-mail válido.'; return; }
      if (getUsers().some((x) => x.email === em)) { err.textContent = 'Este e-mail já é usado por outra conta.'; return; }
      const prob = passwordProblem(pw); if (prob) { err.textContent = prob; return; }
      const nu = await makeUser({ name, email: em, role: 'admin' }, pw); setUsers(getUsers().concat(nu)); views['admin/administradores'](params); toast(`${firstName(name)} agora é administrador.`);
    };
  };

  // ---------- Colocar no ar (administração) ----------
  views['admin/lancamento'] = function () {
    const u = panelGuard('admin'); if (!u) return;
    const steps = [['Aprovar o visual e o funcionamento', 'Teste o site como cliente, como fotógrafo e como administrador e anote o que quer mudar.', 'Você'],
      ['Registrar o domínio', 'Escolha o endereço, como lenshubb.com.br, e veja no Registro.br se está livre.', 'Você'],
      ['Ligar contas e banco de dados', 'Trocar a simulação pelo Supabase: logins de verdade, confirmação por e-mail e regras para cada fotógrafo só ver o que é dele. Você cria a conta.', 'Você e o Claude'],
      ['Guardar as fotos', 'Originais em área privada. O servidor gera a cópia pequena com marca d\'água e só libera o original depois do pagamento.', 'Claude'],
      ['Ligar o pagamento', 'Conta do Mercado Pago com divisão de pagamentos, testes com cartões de teste e depois vendas reais.', 'Você e o Claude'],
      ['Busca por selfie', 'Contratar um serviço de reconhecimento facial, cobrado por uso. Dá para lançar antes só com número e nome.', 'Decisão sua'],
      ['Termos e privacidade', 'Contrato com fotógrafos, termos de uso e política de privacidade revisados por um advogado.', 'Advogado'],
      ['Lançar com poucos fotógrafos', 'Comece com um ou dois eventos reais, corrija o que aparecer e só depois divulgue.', 'Você']];
    adminShell('lancamento', 'Colocar no ar', 'O que falta para a Lens Hubb funcionar com clientes reais, na ordem.', `<div class="notice">Este site é uma demonstração: contas, fotos e vendas ficam só no navegador de quem está usando, e nenhum pagamento é cobrado.</div>
      <div class="launch">${steps.map(([t, d, w], i) => `<div class="panel"><h2 style="font-size:1.05rem">${i + 1}. ${t}</h2><p>${d}</p><span class="who">Quem faz: ${w}</span></div>`).join('')}</div>`);
  };

  // ---------- Como funciona (guia) ----------
  views['como-funciona'] = function (params, query) {
    main.innerHTML = `<div class="wrap"><div class="page-title"><h1>Como funciona</h1><p>Para quem compra e para quem vende fotos na Lens Hubb.</p></div>
      <div class="guide"><nav class="guide-nav" aria-label="Nesta página"><a href="#g-comprar">Comprar suas fotos</a><a href="#g-privada">Galeria privada</a><a href="#g-vender">Vender suas fotos</a><a href="#g-receber">Como o fotógrafo recebe</a><a href="#g-protecao">Proteção das fotos</a><a href="#g-lgpd">Privacidade e LGPD</a></nav>
      <div class="guide-body">
        <section id="g-comprar"><h2>Comprar suas fotos</h2><ol><li>Busque o evento pelo nome, pela cidade ou pela data.</li><li>Encontre você pelo número, pelo nome ou por uma selfie.</li><li>Coloque as fotos no carrinho. Com 4 ou mais do mesmo evento, vale o preço de pacote.</li><li>Crie sua conta e pague por Pix ou cartão.</li><li>Baixe em alta, sem marca d'água. As fotos ficam guardadas em “Minha conta”.</li></ol></section>
        <section id="g-privada"><h2>Galeria privada</h2><p>Casamentos, formaturas e festas não ficam abertos ao público. O fotógrafo envia um link e uma senha, você marca as fotos de que gostou e ele recebe a lista.</p></section>
        <section id="g-vender"><h2>Vender suas fotos</h2><ol><li>Crie sua página com o nome da sua marca.</li><li>A equipe da Lens Hubb confere o cadastro e aprova.</li><li>Crie o evento, defina o preço e envie as fotos.</li><li>Divulgue o link do evento ou da sua página.</li></ol><p><a href="#/para-fotografos" style="color:var(--accent);font-weight:600">Veja quanto você recebe por venda</a></p></section>
        <section id="g-receber"><h2>Como o fotógrafo recebe</h2><p>O fotógrafo conecta a conta dele do Mercado Pago. A cada venda, a parte dele vai direto para essa conta e a comissão de ${commission()}% vai para a Lens Hubb. A taxa do Mercado Pago é cobrada à parte.</p></section>
        <section id="g-protecao"><h2>Proteção das fotos</h2><p>Antes da compra, as fotos aparecem pequenas e com a marca d'água do fotógrafo. Isso desestimula a cópia, mas nenhum site impede o print de tela. Por isso o arquivo original só é liberado depois do pagamento.</p></section>
        <section id="g-lgpd"><h2>Privacidade e LGPD</h2><ul><li>A selfie só é usada se você autorizar, e só para procurar suas fotos naquele evento.</li><li>Você pode pedir para tirar do ar uma foto em que aparece.</li><li>O fotógrafo vê o nome e o e-mail de quem comprou dele, para dar suporte.</li></ul><p>Os termos de uso e a política de privacidade completos entram antes do lançamento.</p></section>
      </div></div></div>`;
    $$('.guide-nav a', main).forEach((a) => a.onclick = (e) => { e.preventDefault(); document.querySelector(a.getAttribute('href')).scrollIntoView({ behavior: 'smooth' }); });
    const el = query.get('secao') && document.getElementById(query.get('secao')); if (el) setTimeout(() => el.scrollIntoView(), 50);
  };

  views.notFound = function () { main.innerHTML = `<div class="wrap"><div class="empty"><h2>Página não encontrada</h2><p>O link pode estar incompleto.</p><a class="btn" href="#/">Ir para o início</a></div></div>`; };

  /* ================= Rotas ================= */
  const ROUTES = { '': 'home', evento: 'evento', acesso: 'acesso', galeria: 'galeria', enviado: 'enviado', carrinho: 'carrinho', checkout: 'checkout', compra: 'compra',
    entrar: 'entrar', cadastro: 'cadastro', recuperar: 'recuperar', conta: 'conta', 'como-funciona': 'como-funciona', fotografos: 'fotografos', fotografo: 'fotografo', 'para-fotografos': 'para-fotografos', 'cadastro-fotografo': 'cadastro-fotografo', admin: 'admin', painel: 'admin' };
  let currentRoute = '';
  function router() {
    const raw = location.hash.replace(/^#/, '') || '/';
    if (!raw.startsWith('/')) return;
    const [path, qs] = raw.split('?');
    const parts = path.split('/').filter(Boolean), query = new URLSearchParams(qs || '');
    let name = ROUTES[parts[0] || ''], args = parts.slice(1);
    if ((parts[0] === 'admin' || parts[0] === 'painel') && parts[1]) { name = 'admin/' + parts.slice(1).join('/'); args = []; if (!views[name]) name = null; }
    $$('.lightbox, .drawer, .backdrop, .modal-back').forEach((el) => el.remove());
    document.body.classList.remove('admin-mode');
    currentRoute = name || '';
    (views[name] || views.notFound)(args, query);
    const navKey = name === 'home' || name === 'evento' ? 'home' : name === 'fotografo' ? 'fotografos' : name;
    $$('.main-nav a').forEach((a) => { if (a.dataset.nav === navKey) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    window.scrollTo({ top: 0, behavior: 'instant' });
    const h1 = main.querySelector('h1');
    document.title = name === 'home' ? 'Lens Hubb: encontre e venda fotos de eventos' : `${h1 ? h1.textContent : 'Lens Hubb'} | Lens Hubb`;
  }
  window.addEventListener('hashchange', router);
  window.addEventListener('storage', (e) => {
    invalidateEvents();
    if (e.key === 'lenshubb_orders' && currentRoute.startsWith('admin')) { router(); toast('Novo pedido recebido.'); }
    if (e.key === 'lenshubb_cart') updateCartBadge();
    if (e.key === 'lenshubb_session' || e.key === 'lenshubb_users') renderAuthSlot();
  });
  $('#reset-demo').onclick = async () => {
    Object.keys(localStorage).filter((k) => k.startsWith('lenshubb_')).forEach((k) => localStorage.removeItem(k));
    Object.keys(sessionStorage).filter((k) => k.startsWith('lenshubb_')).forEach((k) => sessionStorage.removeItem(k));
    invalidateEvents(); await initDB(); updateCartBadge(); renderAuthSlot(); toast('Demonstração reiniciada.'); location.hash = '#/'; router();
  };

  /* Atalhos para testar telas, só no computador de quem desenvolve (ex.: ?tour=fotografo). */
  async function applyTour() {
    if (!/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return;
    const q = new URLSearchParams(location.search), ids = { admin: 'u-admin', fotografo: 'u-ana', cliente: 'u-mariana', pendente: 'u-bruno' }, t = q.get('tour');
    if (t) setSession(getUsers().find((u) => u.id === ids[t]) || null);
    if (q.get('carrinho')) setCart([1, 7, 13].map((n) => ({ ev: 'corrida-araucarias-10k', n })));
  }

  (async function boot() {
    try { await initDB(); await applyTour(); }
    catch (e) { main.innerHTML = '<div class="wrap"><div class="empty"><h2>Não foi possível iniciar</h2><p>Abra o site pelo endereço https:// (o login de demonstração precisa de conexão segura).</p></div></div>'; return; }
    updateCartBadge(); renderAuthSlot(); router();
  })();
})();
