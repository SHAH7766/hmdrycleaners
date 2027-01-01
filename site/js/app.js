// Page behaviour. Everything works without the 3D scene, which loads last.
{
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement, calm = matchMedia('(prefers-reduced-motion: reduce)').matches, WA = 'https://wa.me/923154211251';

/* content */
const clients = [['civil-services-academy', 'Civil Services Academy', 226, 128], ['packages-mall', 'Packages Mall', 155, 128], ['sapphire', 'Sapphire', 119, 128], ['j', 'J.', 128, 128], ['lgs', 'LGS', 101, 128], ['dera', 'Dera Restaurant', 134, 128], ['rupali', 'Rupali Polyester', 142, 64], ['soneri-bank', 'Soneri Bank', 143, 128], ['lake-city', 'Lake City Lahore', 207, 128], ['dunya', 'Dunya', 128, 128], ['royal-palm', 'Royal Palm Golf and Country Club', 147, 128]];
const row = (hide) => `<ul${hide ? ' aria-hidden="true"' : ''}>${clients.map(([f, n, w, h]) => `<li><img src="img/logo-${f}.webp" alt="${hide ? '' : n}" width="${w}" height="${h}" loading="lazy" decoding="async"></li>`).join('')}</ul>`;
$('#belt').innerHTML = row() + row(true);
$('#rack').innerHTML = [
  ['dry-cleaning', 'Dry cleaning', 'Suits, dresses and delicates in fabric-safe solvents, pressed and packed.', 'White laundry being taken out of a cleaning machine'],
  ['laundry-press', 'Laundry and press', 'Shirts, trousers, bedding and linens, returned folded or on hangers.', 'Freshly pressed white shirt in a clear cover'],
  ['steam-ironing', 'Steam ironing', 'Sharp creases and a smooth finish, with heat set for each fabric.', 'Steam press machine'],
  ['stain-treatment', 'Stain treatment', 'Food, oil and ink, spot-tested first, then treated with colour-safe methods.', 'White cloth with orange food stains'],
].map(([f, t, d, alt], i) => `<li style="--i:${i}"><div class="card"><img src="img/${f}-360.webp" srcset="img/${f}-360.webp 360w, img/${f}-640.webp 640w" sizes="(max-width:1000px) 46vw, 290px" alt="${alt}" width="360" height="450" loading="lazy" decoding="async"><div><h3>${t}</h3><p>${d}</p></div></div></li>`).join('');

/* order: id -> [name, steam press, dry clean] in rupees, from the shop's own list. null = ask */
const P = { kurta: ['Kurta', 150, 300], shalwar: ['Shalwar', 150, 200], kameez: ['Kameez', 150, 250], balochi: ['Balochi shalwar kameez', 300, 500], lshirt: ['Ladies shirt', 250, 500], plain2: ['Ladies plain, 2 piece', 400, 800], plain3: ['Ladies plain, 3 piece', 500, 1000], bridal: ['Ladies kaamdar, 3 piece', 1500, 2500], gharara: ['Gharara or sharara', 1000, 2000], dupatta: ['Dupatta', 200, 400], kids2: ['Kids suit, 2 piece', 300, 700], suit: ['Suit', null, null], teddy: ['Teddy bear', null, 1000] };
const listed = Object.keys(P).filter(k => k !== 'suit' && k !== 'teddy');
const rs = (n) => 'Rs ' + Math.round(n).toLocaleString('en-PK'), price = (k) => { const [id, m] = k.split(':'); return P[id][+m + 1]; };
const label = (k) => { const [id, m] = k.split(':'); return id === 'teddy' ? '' : +m ? 'Dry clean' : 'Steam press'; };
const state = { m: 1, q: {}, name: '', addr: '', way: 'pickup', day: '' };
try { const s = JSON.parse(sessionStorage.getItem('hm-order-2')); if (s) { for (const k in s.q) if (P[k.split(':')[0]] && /:[01]$/.test(k) && s.q[k] > 0) state.q[k] = Math.min(99, s.q[k] | 0); for (const k of ['name', 'addr', 'way', 'day']) state[k] = String(s[k] || state[k]); } } catch {}
const stepper = (k, n) => n ? `<span class="step"><button type="button" data-k="${k}" data-d="-1" aria-label="One less ${P[k.split(':')[0]][0]}">−</button><span>${n}</span><button type="button" data-k="${k}" data-d="1" aria-label="One more ${P[k.split(':')[0]][0]}">+</button></span>` : `<button type="button" class="pill${k.startsWith('suit') ? ' white' : ' red'}" data-k="${k}" data-d="1" aria-label="Add ${P[k.split(':')[0]][0]} to order">${$('[data-step="' + k + '"]') === cell ? 'Add to order' : 'Add'}</button>`;
let cell = null; const fill = (el, k) => { const n = state.q[k] || 0, sig = k + n; if (el.dataset.sig === sig) return; el.dataset.sig = sig; const had = el.contains(document.activeElement) && document.activeElement.dataset.d; cell = el; el.innerHTML = stepper(k, n); if (had) ($(`[data-d="${had}"]`, el) || $('button', el)).focus({ preventScroll: true }); };
$('#list').innerHTML = listed.map(k => `<li><span>${P[k][0]}</span><output></output><div></div></li>`).join('');
let shown = 0, roll = 0;
const rollTo = (v) => { cancelAnimationFrame(roll); const out = $('#total'), a = shown, t0 = performance.now(); if (calm || !$('#slip').open) { shown = v; out.textContent = rs(v); return; } const f = (t) => { const k = Math.min(1, Math.max(0, (t - t0) / 450)); shown = a + (v - a) * (1 - (1 - k) ** 3); out.textContent = rs(shown); if (k < 1) roll = requestAnimationFrame(f); }; roll = requestAnimationFrame(f); };
function draw() {
  $$('[data-step]').forEach(el => fill(el, el.dataset.step));
  $('#seg').classList.toggle('b', !state.m); $$('#seg button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.m === state.m));
  $$('#list li').forEach((li, i) => { const k = `${listed[i]}:${state.m}`; $('output', li).textContent = rs(price(k)); fill($('div', li), k); });
  const ks = Object.keys(state.q), count = ks.reduce((a, k) => a + state.q[k], 0), total = ks.reduce((a, k) => a + (price(k) || 0) * state.q[k], 0), ask = ks.some(k => price(k) === null);
  $('#badge').textContent = count;
  const ul = $('#lines'), act = ul.contains(document.activeElement) && document.activeElement.dataset; ul.innerHTML = ks.map(k => `<li><span>${P[k.split(':')[0]][0]}<small>${[label(k), price(k) === null ? 'price on WhatsApp' : rs(price(k) * state.q[k])].filter(Boolean).join(', ')}</small></span>${stepper(k, state.q[k])}</li>`).join('') || '<li class="empty">Nothing here yet. Add a kurta, a suit or even a teddy bear.</li>';
  if (act?.k) ($(`[data-k="${act.k}"][data-d="${act.d}"]`, ul) || $('#close')).focus({ preventScroll: true });
  rollTo(total);
  $$('#way button').forEach(b => b.setAttribute('aria-pressed', b.dataset.w === state.way)); $('#addrbox').hidden = state.way !== 'pickup'; $$('#days button').forEach(b => b.setAttribute('aria-pressed', b.dataset.day === state.day));
  const line = (k) => `• ${state.q[k]} × ${P[k.split(':')[0]][0]}${label(k) && ', ' + label(k).toLowerCase()}: ${price(k) === null ? 'please tell me the price' : rs(price(k) * state.q[k])}`;
  const msg = ['Assalam o alaikum, I would like to place an order.', ...ks.map(line), count && total && `Estimate: ${rs(total)}${ask ? ' plus the items to price' : ''}`, state.day && `${state.way === 'pickup' ? 'Pickup' : 'Drop-off'}: ${state.day}`, state.way === 'pickup' && state.addr.trim() && `Address: ${state.addr.trim()}`, state.name.trim() && `Name: ${state.name.trim()}`].filter(Boolean).join('\n');
  $$('.send').forEach(x => { x.href = WA + '?text=' + encodeURIComponent(msg); });
  $('#sumline').textContent = count ? `${count} ${count === 1 ? 'piece' : 'pieces'} in your order${total ? `, about ${rs(total)}` : ''}. We’ll confirm on WhatsApp.` : 'We’ll confirm the time on WhatsApp.';
  try { sessionStorage.setItem('hm-order-2', JSON.stringify(state)); } catch {}
}
function fly(from) { // the garment hops into the order pill
  const cart = $('#cart'), bump = () => { cart.classList.remove('bump'); void cart.offsetWidth; cart.classList.add('bump'); }; if (calm || !from.animate) return bump();
  const a = from.getBoundingClientRect(), b = cart.getBoundingClientRect(), x0 = a.left + a.width / 2 - 32, y0 = a.top - 20, x1 = b.left + b.width / 2 - 32, y1 = b.top + b.height / 2 - 32, el = document.createElement('div'); el.className = 'fly'; el.innerHTML = '<div><svg><use href="#shirt"/></svg></div>'; document.body.append(el);
  const o = { duration: 720, fill: 'forwards' }; el.animate([{ transform: `translateX(${x0}px)` }, { transform: `translateX(${x1}px)` }], { ...o, easing: 'cubic-bezier(.3,0,.7,1)' });
  el.firstChild.animate([{ transform: `translateY(${y0}px) scale(.5)` }, { transform: `translateY(${Math.min(y0, y1) - Math.min(90, y0 * .2)}px) scale(1.25) rotate(-200deg)`, offset: .45 }, { transform: `translateY(${y1}px) scale(.3) rotate(-380deg)` }], { ...o, easing: 'ease-in-out' }).finished.then(() => { el.remove(); bump(); });
}
document.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; const k = b.dataset.k, n = Math.min(99, Math.max(0, (state.q[k] || 0) + +b.dataset.d)); if (+b.dataset.d > 0 && !b.closest('dialog')) fly(b); if (n) state.q[k] = n; else delete state.q[k]; draw(); });
$('#seg').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { state.m = +b.dataset.m; draw(); } });
$('#way').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { state.way = b.dataset.w; draw(); } });
for (const k of ['name', 'addr']) { $('#' + k).value = state[k]; $('#' + k).addEventListener('input', e => { state[k] = e.target.value; draw(); }); }
$('#form').addEventListener('submit', e => { e.preventDefault(); $('#form .send').click(); });
const slip = $('#slip'); $('#cart').addEventListener('click', () => { slip.showModal(); draw(); }); $('#close').addEventListener('click', () => slip.close()); slip.addEventListener('click', e => { if (e.target === slip) slip.close(); });
$('#pick').addEventListener('click', () => { slip.close(); $('#form').scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' }); });

/* Lahore time: open now, next open days, this year */
const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Karachi', weekday: 'short', hour: '2-digit', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(new Date()).reduce((o, p) => (o[p.type] = p.value, o), {});
const h = +parts.hour, sat = parts.weekday === 'Sat', sun = parts.weekday === 'Sun', from = sat ? 10 : 9, to = sat ? 16 : 18, isOpen = !sun && h >= from && h < to, clock = (n) => (n > 12 ? n - 12 : n) + (n < 12 ? ' am' : ' pm');
$('#open').textContent = isOpen ? `Open now, until ${clock(to)}` : !sun && h < from ? `Closed now, opens at ${clock(from)}` : `Closed now, opens ${parts.weekday === 'Fri' ? 'Saturday at 10 am' : sat || sun ? 'Monday at 9 am' : 'tomorrow at 9 am'}`; $('#open').classList.toggle('yes', isOpen);
const days = []; for (let i = h < to - 1 ? 0 : 1; days.length < 6; i++) { const d = new Date(Date.UTC(+parts.year, +parts.month - 1, +parts.day + i)); if (d.getUTCDay()) days.push(d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).replace(',', '')); }
if (!days.includes(state.day)) state.day = days[0]; $('#days').innerHTML = days.map(d => `<button type="button" data-day="${d}">${d}</button>`).join(''); $('#days').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { state.day = b.dataset.day; draw(); } });
const year = +parts.year; $('#yr').textContent = year;
const a92 = String(year), b92 = '1992'; // the years wind back to where it began
$('#odo').innerHTML = [...a92].map((c, i) => { const n = (+c - +b92[i] + 10) % 10 + (i > 1 ? 10 : 0) * (i - 1); return `<span><u>${b92[i]}</u><i style="--n:${calm ? n : 0};transition-delay:${i * .08}s" data-n="${n}">${Array.from({ length: n + 1 }, (_, k) => (+c - k % 10 + 10) % 10).join('<br>')}</i></span>`; }).join('');
draw();

/* reveals */
const book = $('#book'), io = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; io.unobserve(e.target); const t = e.target; if (t.id === 'odo') $$('i', t).forEach(i => i.style.setProperty('--n', i.dataset.n)); if (t === book) setTimeout(() => t.classList.add('open'), calm ? 0 : 650); t.classList.add('in'); }), { rootMargin: '0px 0px -18% 0px' });
$$('.rv,.rack>li,#odo,#book').forEach(n => io.observe(n)); $('.front').addEventListener('click', () => book.classList.add('open'));

/* panels: layout is measured on resize, never while scrolling */
const panels = $$('.panel'), links = $$('#nav a'), show = $('#show'), HOLD = .55 / 1.55; let M, cur = -1, due = 0;
const measure = () => { const H = $('.stagebox').offsetHeight, z = $('#zone'); return M = { step: H * 1.55, hold: HOLD, H, end: show.offsetHeight, rates: $('#rates').offsetTop - 200, story: $('#story').offsetTop - 200, visit: $('#visit').offsetTop - 300, wide: innerWidth > innerHeight, zone: { x: z.offsetLeft, y: z.offsetTop, w: z.offsetWidth, h: z.offsetHeight } }; };
function onScroll() { due = 0; const y = scrollY, f = y / M.step, i = Math.floor(f), p = y > M.end - M.H * .5 ? 4 : Math.min(3, f - i > HOLD + (1 - HOLD) * .5 ? i + 1 : i), c = p < 4 ? p : y > M.visit ? 5 : y > M.rates && y < M.story ? 4 : 6;
  if (c === cur) return; cur = c; panels.forEach((s, k) => s.classList.toggle('on', k === Math.min(p, 3))); links.forEach((l, k) => { const on = k === c; l.classList.toggle('on', on); if (on) { l.setAttribute('aria-current', 'true'); const n = $('#nav'); n.scrollTo({ left: l.offsetLeft - n.offsetLeft - n.clientWidth / 2 + l.offsetWidth / 2, behavior: calm ? 'auto' : 'smooth' }); } else l.removeAttribute('aria-current'); }); }
addEventListener('scroll', () => { due ||= requestAnimationFrame(onScroll); }, { passive: true });
const ro = new ResizeObserver(() => { measure(); cur = -1; onScroll(); }); ro.observe(show); ro.observe(document.body); measure(); onScroll();
$('#nav').addEventListener('click', e => { const l = e.target.closest('[data-p]'); if (l) { e.preventDefault(); scrollTo({ top: l.dataset.p * M.step + 2, behavior: calm ? 'auto' : 'smooth' }); } }); // sticky panels need their flow position

/* the 3D loads only after the page is readable */
const fail = () => { root.classList.remove('gl'); root.classList.add('nogl'); panels.forEach(p => { if (!$('.still', p)) $('.word', p).insertAdjacentHTML('afterend', `<img class="still" src="img/still-${p.id}.webp" alt="" loading="lazy">`); }); };
const acts = $$('.seal'), first = acts.map(b => $('span', b).textContent); let scene;
acts.forEach(b => b.addEventListener('click', () => scene?.act(+b.dataset.act)));
function load3d() { const s = document.createElement('script'); s.src = 'js/scene.js'; s.onerror = fail; s.onload = () => { try { window.hm = scene = HMScene($('#gl'), { measure, zones: $$('.play'), ready: () => root.classList.add('gl'), fail, state: (i, done) => { $('span', acts[i]).textContent = done && i < 2 ? ['Spotless! Again?', 'Crisp! Again?'][i] : first[i]; } }); } catch (e) { console.warn('3D scene unavailable:', e.message); fail(); } }; document.head.append(s); }
const soon = () => 'requestIdleCallback' in window ? requestIdleCallback(load3d, { timeout: 500 }) : setTimeout(load3d, 100);
if (document.readyState === 'complete') soon(); else addEventListener('load', soon, { once: true });
}
