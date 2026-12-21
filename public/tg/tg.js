/* Форма заявки внутри Telegram-бота (Telegram Mini App).
   Заявка уходит на тот же /api/lead, что и с сайта, вместе с initData - подписью Telegram.
   Сервер проверяет подпись и добавляет в заявку ссылку на профиль клиента. */
import { PRICES, BODY_BRANDING_PRICE, MANAGER, formatNumber, hoursWord } from './prices.mjs?v=1';

const tg = window.Telegram && window.Telegram.WebApp;
const inTg = !!(tg && tg.initData);
const $ = (s) => document.querySelector(s);
const pick = (name) => (document.querySelector(`input[name="${name}"]:checked`) || {}).value || '';
const startedAt = Date.now();

const f = {
  name: $('#name'), phone: $('#phone'), date: $('#date'), time: $('#time'),
  brand: $('#brand'), tag: $('#tag'), wishes: $('#wishes'), website: $('#website'),
};

/* ---------- Telegram: тема, большая кнопка внизу, имя из профиля ---------- */
if (inTg) {
  document.documentElement.classList.add('in-tg');
  tg.ready();
  tg.expand();
  const u = tg.initDataUnsafe && tg.initDataUnsafe.user;
  if (u && !f.name.value) f.name.value = [u.first_name, u.last_name].filter(Boolean).join(' ').slice(0, 60);
  // ссылки открываем внутри Telegram
  $('#error-link').addEventListener('click', (e) => { e.preventDefault(); tg.openTelegramLink(`https://t.me/${MANAGER}`); });
  $('#site-link').addEventListener('click', (e) => { e.preventDefault(); tg.openLink('https://fotobudkatashkent.uz/'); });
}
// Цвета сайта: светлая или темная тема - как у клиента в Telegram.
// Шапку, фон и большую кнопку Telegram тоже красим в цвета сайта.
const isDark = () => (inTg ? tg.colorScheme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches);
function applyTheme() {
  const dark = isDark();
  document.documentElement.classList.toggle('dark', dark);
  if (!inTg) return;
  const bg = dark ? '#111113' : '#F1F0ED';
  try { tg.setHeaderColor(bg); tg.setBackgroundColor(bg); } catch (e) { /* старый Telegram */ }
  try { if (tg.isVersionAtLeast('7.10')) tg.setBottomBarColor(bg); } catch (e) { /* старый Telegram */ }
  tg.MainButton.setParams(dark ? { color: '#F2F2F3', text_color: '#111113' } : { color: '#1B1B1F', text_color: '#F4F4F5' });
}
applyTheme();
if (inTg) tg.onEvent('themeChanged', applyTheme);

// ---- Фон: поток стеклянных осколков, как на странице IT (по мотивам Aero Shards, reactbits.dev). Свой рисунок на canvas, без библиотек ----
(function () {
  const cv = document.createElement('canvas'); cv.className = 'shards'; cv.setAttribute('aria-hidden', 'true');
  document.body.prepend(cv); const g = cv.getContext('2d');
  let s = 11; const R = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  const mk = (n, ly) => Array.from({ length: n }, () => {
    const k = 3 + (R() * 2.4 | 0), pts = [];
    for (let i = 0; i < k; i++) { const a = i / k * 6.283 + R() * .8, r = .4 + R() * .6; pts.push([Math.cos(a) * r * (1.5 + R() * 1.4), Math.sin(a) * r * .55]); }
    return { u: R(), v: R() - .5, sz: (ly ? 9 : 15) + R() * (ly ? 13 : 26), sp: .55 + R() * .9, rot: R() * 6.283, rs: (R() - .5) * .5, pts, ly };
  });
  const S = mk(40, 1).concat(mk(56, 0)); // на телефоне осколков меньше, чем на странице IT
  let W = 0, H = 0, dpr = 1, last = 0, raf = 0, T = 0;
  const size = () => { dpr = Math.min(devicePixelRatio || 1, 1.5); W = innerWidth; H = innerHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); };
  function draw() {
    if (!W) size();
    const dk = document.documentElement.classList.contains('dark');
    const fill = dk ? '206,206,220' : '139,124,244', edge = dk ? '243,239,46' : '109,93,240', edge2 = dk ? '255,255,255' : '246,150,100';
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    for (let i = 0; i < S.length; i++) {
      const o = S[i]; const p = (o.u + T * o.sp * .011) % 1, x = p * W * 1.15 - W * .08, f = Math.max(0, 1 - p);
      const cy = o.ly ? H * (.74 + .1 * Math.sin(p * 2.6 + 1 + T * .09)) : H * (.4 + .2 * Math.sin(p * 3.3 + T * .13)), band = H * (o.ly ? .2 : .26) * (.25 + .75 * f), y = cy + o.v * band;
      const sc = o.sz * (.35 + .65 * f) * (W < 700 ? .7 : 1), al = Math.pow(f, 1.15) * (o.ly ? .45 : 1); if (al < .02) continue;
      const r = o.rot + T * o.rs, c = Math.cos(r), n = Math.sin(r);
      g.beginPath();
      for (let j = 0; j < o.pts.length; j++) { const q = o.pts[j], px = x + (q[0] * c - q[1] * n) * sc, py = y + (q[0] * n + q[1] * c) * sc; j ? g.lineTo(px, py) : g.moveTo(px, py); }
      g.closePath(); g.fillStyle = `rgba(${fill},${(al * (dk ? .15 : .2)).toFixed(3)})`; g.fill();
      if (!o.ly) {
        g.strokeStyle = `rgba(${i % 5 ? edge : edge2},${(al * .5).toFixed(3)})`; g.lineWidth = 1.1;
        const a = o.pts[0], b = o.pts[1]; g.beginPath();
        g.moveTo(x + (a[0] * c - a[1] * n) * sc, y + (a[0] * n + a[1] * c) * sc); g.lineTo(x + (b[0] * c - b[1] * n) * sc, y + (b[0] * n + b[1] * c) * sc); g.stroke();
      }
    }
  }
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  let cap = 0, slow = 0, cnt = 0; // если телефон не тянет - сами опускаемся до 30 кадров
  const step = (t) => {
    raf = requestAnimationFrame(step); const dt = t - last; if (cap && dt < cap) return;
    T += Math.min(.1, dt / 1000); last = t; draw();
    if (!cap) { cnt++; if (dt > 24) slow++; if (cnt >= 90) { if (slow > 45) cap = 32; cnt = 0; slow = 0; } }
  };
  const start = () => { cancelAnimationFrame(raf); raf = 0; if (document.hidden) return; if (still()) { T = 3; draw(); return; } last = performance.now(); raf = requestAnimationFrame(step); };
  addEventListener('resize', () => { size(); if (still()) draw(); });
  document.addEventListener('visibilitychange', start);
  if (inTg) tg.onEvent('themeChanged', () => { if (still()) draw(); });
  start();
})();
const haptic = (type) => { try { tg.HapticFeedback.notificationOccurred(type); } catch (e) { /* нет вибро */ } };
const tick = () => { try { tg.HapticFeedback.selectionChanged(); } catch (e) { /* нет вибро */ } };

/* ---------- Часы кнопками и время начала ---------- */
const hoursBox = $('#hours');
for (const h of Object.keys(PRICES).map(Number)) {
  hoursBox.insertAdjacentHTML('beforeend',
    `<label class="hour" aria-label="${h} ${hoursWord(h)}"><input type="radio" name="hours" value="${h}"${h === 4 ? ' checked' : ''}>` +
    `<span>${h}<small>ч</small></span></label>`);
}
for (let m = 8 * 60; m <= 23 * 60 + 30; m += 30) {
  const t = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  f.time.add(new Option(t, t));
}
const today = new Date();
f.date.min = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

/* ---------- Итог: число плавно "докручивается" до новой суммы ---------- */
const total = () => PRICES[Number(pick('hours'))] + (pick('branding') === 'Корпус и рамка' ? BODY_BRANDING_PRICE : 0);
let shown = 0, anim = 0;
function rollTo(target) {
  cancelAnimationFrame(anim);
  const from = shown, t0 = performance.now(), dur = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 450;
  const step = (now) => {
    const k = dur ? Math.min(1, (now - t0) / dur) : 1;
    shown = Math.round(from + (target - from) * (1 - Math.pow(1 - k, 3)));
    $('#total').textContent = formatNumber(Math.round(shown / 1000) * 1000);
    if (k < 1) anim = requestAnimationFrame(step); else { shown = target; $('#total').textContent = formatNumber(target); }
  };
  anim = requestAnimationFrame(step);
}
const BRAND_HINT = {
  'Только рамка': 'Ваш логотип на каждой фотополоске - в подарок',
  'Корпус и рамка': 'Корпус будки в цветах вашего бренда + логотип на каждом фото',
  'Без брендирования': 'Обычная будка, без логотипа на фото',
};
function updateTotal() {
  const h = Number(pick('hours'));
  const br = pick('branding');
  $('#total-what').textContent = `${h} ${hoursWord(h)}${br === 'Корпус и рамка' ? ' + корпус в бренде' : ''}`;
  $('#brand-hint').textContent = BRAND_HINT[br];
  $('#brand-row').hidden = br === 'Без брендирования';
  rollTo(total());
  if (inTg) tg.MainButton.setText(`Отправить заявку · ${formatNumber(total())} сум`);
}
document.querySelectorAll('input[name="hours"], input[name="branding"]').forEach((el) => el.addEventListener('change', () => { tick(); updateTotal(); }));
document.querySelectorAll('input[name="event"]').forEach((el) => el.addEventListener('change', tick));

/* ---------- Телефон: маска +998 XX XXX XX XX и кнопка "Из Telegram" ---------- */
function phoneDigits(value) {
  let d = String(value).replace(/\D/g, '');
  if (d.startsWith('998')) d = d.slice(3);
  else if (d.length > 9 && d.startsWith('8')) d = d.slice(1);
  return d.slice(0, 9);
}
function formatPhone(d) {
  let out = '+998';
  if (d.length) out += ' ' + d.slice(0, 2);
  if (d.length > 2) out += ' ' + d.slice(2, 5);
  if (d.length > 5) out += ' ' + d.slice(5, 7);
  if (d.length > 7) out += ' ' + d.slice(7, 9);
  return out;
}
f.phone.addEventListener('focus', () => { if (!f.phone.value) f.phone.value = '+998 '; });
f.phone.addEventListener('blur', () => { if (!phoneDigits(f.phone.value).length) f.phone.value = ''; });
f.phone.addEventListener('input', (e) => {
  const deleting = e.inputType && e.inputType.startsWith('delete');
  const d = phoneDigits(f.phone.value);
  f.phone.value = deleting && !d.length ? '+998 ' : formatPhone(d);
  if (d.length === 9) setError(f.phone, false);
});
f.name.addEventListener('input', () => { if (f.name.value.trim()) setError(f.name, false); });

// Номер из Telegram (Telegram сам спрашивает разрешение). Подходит только узбекский номер +998.
if (inTg && tg.isVersionAtLeast && tg.isVersionAtLeast('6.9')) {
  const btn = $('#share-phone');
  btn.hidden = false;
  btn.addEventListener('click', () => {
    tg.requestContact((ok, res) => {
      const num = ok && res && res.responseUnsafe && res.responseUnsafe.contact && res.responseUnsafe.contact.phone_number;
      if (!num) return;
      const d = String(num).replace(/\D/g, '');
      if (d.startsWith('998') && d.length === 12) { f.phone.value = formatPhone(d.slice(3)); setError(f.phone, false); }
      else tg.showAlert('Нужен номер Узбекистана (+998). Впишите его вручную.');
    });
  });
}

/* ---------- Проверка и отправка ---------- */
function setError(input, on) {
  input.setAttribute('aria-invalid', String(on));
  $('#' + input.id + '-error').hidden = !on;
}
function validate() {
  const nameOk = !!f.name.value.trim();
  const phoneOk = phoneDigits(f.phone.value).length === 9;
  setError(f.name, !nameOk);
  setError(f.phone, !phoneOk);
  const bad = !nameOk ? f.name : !phoneOk ? f.phone : null;
  if (bad) { bad.scrollIntoView({ block: 'center', behavior: 'smooth' }); bad.focus({ preventScroll: true }); haptic('error'); }
  return !bad;
}

/* ---------- Кошка на экране "Отправлено" (та же анимация LottieFiles, что в подвале сайта) ---------- */
async function showCat() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  try {
    const { DotLottie } = await import('https://cdn.jsdelivr.net/npm/@lottiefiles/dotlottie-web@0.80.0/+esm');
    const cv = $('#done-cat');
    const cat = new DotLottie({
      canvas: cv, src: '/img/cats/cat-sleep.lottie', autoplay: true, loop: true,
      layout: { fit: 'contain', align: [0.5, 1] }, renderConfig: { autoResize: true }, stateMachineId: 'StateMachine1',
    });
    cat.addEventListener('load', () => cv.classList.add('is-ready'));
  } catch (e) { /* без кошки тоже работает */ }
}

let sending = false;
async function send() {
  if (sending) return;
  $('#error').hidden = true;
  if (!validate()) return;
  const branding = pick('branding');
  const noBrand = branding === 'Без брендирования';
  const hours = Number(pick('hours'));
  const payload = {
    name: f.name.value.trim(),
    phone: formatPhone(phoneDigits(f.phone.value)),
    date: f.date.value,
    time: f.time.value,
    event: pick('event'),
    hours,
    price: total(),
    branding,
    wishes: f.wishes.value.trim(),
    brand: noBrand ? '' : f.brand.value.trim(),
    tag: noBrand ? '' : f.tag.value.trim(),
    page: location.href.split('#')[0],
    website: f.website.value,
    elapsedMs: Date.now() - startedAt,
    initData: inTg ? tg.initData : '',
  };
  sending = true;
  const btn = $('#submit');
  btn.disabled = true; btn.textContent = 'Отправляем...';
  if (inTg) tg.MainButton.showProgress(false);
  try {
    const res = await fetch('/api/lead', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout ? AbortSignal.timeout(25000) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || 'HTTP ' + res.status);
    $('#done-name').textContent = payload.name;
    $('#done-sum').textContent = `${hours} ${hoursWord(hours)} · ${formatNumber(payload.price)} сум`;
    $('#form').hidden = true;
    document.querySelector('.intro').hidden = true;
    $('#done').hidden = false;
    window.scrollTo(0, 0);
    $('#done-title').focus({ preventScroll: true });
    haptic('success');
    showCat();
    if (inTg) {
      tg.MainButton.hideProgress();
      tg.MainButton.setText('Закрыть');
      tg.MainButton.offClick(send);
      tg.MainButton.onClick(() => tg.close());
    }
  } catch (err) {
    const msg = err && err.message && !/^HTTP|fetch|network|abort|timeout/i.test(err.message) ? err.message + '.' : 'Не удалось отправить.';
    $('#error-text').textContent = `${msg} Можно написать менеджеру напрямую - @${MANAGER}`;
    $('#error').hidden = false;
    $('#error').scrollIntoView({ block: 'center', behavior: 'smooth' });
    haptic('error');
    if (inTg) tg.MainButton.hideProgress();
  } finally {
    sending = false;
    btn.disabled = false; btn.textContent = 'Отправить заявку';
  }
}
$('#form').addEventListener('submit', (e) => { e.preventDefault(); send(); });

if (inTg) {
  tg.MainButton.setParams({ is_visible: true, is_active: true });
  tg.MainButton.onClick(send);
}
shown = total();
updateTotal();
