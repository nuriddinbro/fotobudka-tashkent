/* Форма заявки внутри Telegram-бота (Telegram Mini App).
   Заявка уходит на тот же /api/lead, что и с сайта, вместе с initData - подписью Telegram.
   Сервер проверяет подпись и добавляет в заявку ссылку на профиль клиента. */
import { PRICES, BODY_BRANDING_PRICE, MANAGER, formatNumber, hoursWord } from './prices.mjs?v=1';

const tg = window.Telegram && window.Telegram.WebApp;
const inTg = !!(tg && tg.initData);
const $ = (s) => document.querySelector(s);
const startedAt = Date.now();

const f = {
  name: $('#name'), phone: $('#phone'), date: $('#date'), time: $('#time'), event: $('#event'),
  hours: $('#hours'), branding: $('#branding'), brand: $('#brand'), tag: $('#tag'), wishes: $('#wishes'), website: $('#website'),
};

/* ---------- Telegram: тема, большая кнопка внизу, имя из профиля ---------- */
if (inTg) {
  document.documentElement.classList.add('in-tg');
  tg.ready();
  tg.expand();
  try { tg.setHeaderColor('secondary_bg_color'); tg.setBackgroundColor('secondary_bg_color'); } catch (e) { /* старый Telegram */ }
  const u = tg.initDataUnsafe && tg.initDataUnsafe.user;
  if (u && !f.name.value) f.name.value = [u.first_name, u.last_name].filter(Boolean).join(' ').slice(0, 60);
  // ссылки открываем внутри Telegram
  $('#error-link').addEventListener('click', (e) => { e.preventDefault(); tg.openTelegramLink(`https://t.me/${MANAGER}`); });
  $('#site-link').addEventListener('click', (e) => { e.preventDefault(); tg.openLink('https://fotobudkatashkent.uz/'); });
}
const haptic = (type) => { try { tg.HapticFeedback.notificationOccurred(type); } catch (e) { /* нет вибро */ } };

/* ---------- Списки: часы с ценой и время начала ---------- */
for (const h of Object.keys(PRICES).map(Number)) {
  const o = new Option(`${h} ${hoursWord(h)} - ${formatNumber(PRICES[h])} сум`, String(h));
  f.hours.add(o);
}
f.hours.value = '4';
for (let m = 8 * 60; m <= 23 * 60 + 30; m += 30) {
  const t = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  f.time.add(new Option(t, t));
}
const today = new Date();
f.date.min = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

/* ---------- Итог ---------- */
const total = () => PRICES[Number(f.hours.value)] + (f.branding.value === 'Корпус и рамка' ? BODY_BRANDING_PRICE : 0);
function updateTotal() {
  const h = Number(f.hours.value);
  const body = f.branding.value === 'Корпус и рамка';
  $('#total').textContent = `${h} ${hoursWord(h)}${body ? ' + корпус' : ''} - ${formatNumber(total())} сум`;
  $('#total-note').textContent = f.branding.value === 'Без брендирования'
    ? 'Без брендирования'
    : body ? 'Корпус в цветах вашего бренда + логотип на каждом фото' : 'Логотип на каждом фото - бесплатно';
  $('#brand-row').hidden = f.branding.value === 'Без брендирования';
  if (inTg) tg.MainButton.setText(`Отправить · ${formatNumber(total())} сум`);
}
f.hours.addEventListener('change', updateTotal);
f.branding.addEventListener('change', updateTotal);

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
  if (bad) { bad.scrollIntoView({ block: 'center', behavior: 'smooth' }); bad.focus(); haptic('error'); }
  return !bad;
}

let sending = false;
async function send() {
  if (sending) return;
  $('#error').hidden = true;
  if (!validate()) return;
  const noBrand = f.branding.value === 'Без брендирования';
  const payload = {
    name: f.name.value.trim(),
    phone: formatPhone(phoneDigits(f.phone.value)),
    date: f.date.value,
    time: f.time.value,
    event: f.event.value,
    hours: Number(f.hours.value),
    price: total(),
    branding: f.branding.value,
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
    $('#form').hidden = true;
    $('#done').hidden = false;
    window.scrollTo(0, 0);
    $('#done-title').focus();
    haptic('success');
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
updateTotal();
