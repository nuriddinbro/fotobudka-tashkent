/**
 * POST /api/lead - принимает заявку с сайта и пересылает ее в Telegram.
 *
 * Нужные переменные окружения (Cloudflare Pages -> Settings -> Variables and Secrets):
 *   TELEGRAM_BOT_TOKEN - токен бота от @BotFather (тип Secret)
 *   TELEGRAM_CHAT_ID   - id группы или чата, куда слать заявки (тип Secret)
 *
 * Тестовый режим: если переменных нет и сайт открыт локально (localhost),
 * заявка просто пишется в лог, а сайт получает "успех".
 * На настоящем сайте без переменных функция вернет ошибку - чтобы заявки
 * не терялись молча, а посетитель увидел кнопку "Написать в Telegram".
 */

const SITE_NAME = 'Fotobudka Tashkent';

const EVENTS = ['Свадьба', 'День рождения', 'Корпоратив', 'Выпускной', 'Промо-мероприятие', 'Другое'];
const MIN_FILL_MS = 3000;       // форма должна заполняться дольше 3 секунд
const MAX_BODY_BYTES = 8 * 1024;

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });

/* Убирает управляющие символы, лишние пробелы и обрезает длину */
function clean(value, max) {
  if (value === undefined || value === null) return '';
  return String(value)
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

/* Экранирование для parse_mode=HTML в Telegram */
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const formatNumber = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

function hoursWord(n) {
  const a = n % 100, b = n % 10;
  if (a >= 11 && a <= 14) return 'часов';
  if (b === 1) return 'час';
  if (b >= 2 && b <= 4) return 'часа';
  return 'часов';
}

/* Токен бота: достаем сам токен (цифры:буквы), даже если вместе с ним вставили лишний текст,
   слово "bot", кавычки или целое сообщение от @BotFather */
export function botToken(env) {
  const raw = String(env.TELEGRAM_BOT_TOKEN || '');
  const m = raw.match(/\d{6,}:[A-Za-z0-9_-]{30,}/);
  if (raw.trim() && !m) console.error('TELEGRAM_BOT_TOKEN не похож на токен бота (ожидается вид 123456789:AAH...)');
  return m ? m[0] : '';
}

/* Проверка, что заявка пришла из мини-приложения нашего бота (initData подписан токеном бота).
   Алгоритм из документации Telegram: core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
   Возвращает данные пользователя Telegram или null, если подпись не сходится или данные старше суток. */
const INIT_DATA_MAX_AGE_S = 24 * 60 * 60;
async function hmac(key, data) {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, typeof data === 'string' ? new TextEncoder().encode(data) : data));
}
export async function checkInitData(initData, token) {
  if (!initData || !token || String(initData).length > 4096) return null;
  const params = new URLSearchParams(String(initData));
  const hash = params.get('hash');
  if (!hash || !/^[0-9a-f]{64}$/.test(hash)) return null;
  params.delete('hash');
  const check = [...params.entries()].map(([k, v]) => `${k}=${v}`).sort().join('\n');
  const secret = await hmac(new TextEncoder().encode('WebAppData'), token);
  const sign = [...await hmac(secret, check)].map((b) => b.toString(16).padStart(2, '0')).join('');
  // сравнение без утечки по времени
  let diff = sign.length ^ hash.length;
  for (let i = 0; i < sign.length; i++) diff |= sign.charCodeAt(i) ^ hash.charCodeAt(i);
  if (diff) return null;
  const age = Date.now() / 1000 - Number(params.get('auth_date'));
  if (!(age < INIT_DATA_MAX_AGE_S)) return null;
  try {
    const user = JSON.parse(params.get('user') || 'null');
    return user && Number.isSafeInteger(user.id) ? user : null;
  } catch { return null; }
}

function isLocal(url) {
  const h = new URL(url).hostname;
  return h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h.endsWith('.localhost');
}

export async function onRequestPost({ request, env }) {
  // Принимаем заявки только со своего сайта
  const origin = request.headers.get('Origin');
  if (origin) {
    try {
      if (new URL(origin).host !== new URL(request.url).host) return json({ ok: false, error: 'Запрос с чужого сайта' }, 403);
    } catch {
      return json({ ok: false, error: 'Неверный запрос' }, 400);
    }
  }

  // Читаем и проверяем тело запроса
  let body;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) return json({ ok: false, error: 'Слишком большая заявка' }, 413);
    body = JSON.parse(text);
  } catch {
    return json({ ok: false, error: 'Неверный формат заявки' }, 400);
  }
  if (!body || typeof body !== 'object') return json({ ok: false, error: 'Неверный формат заявки' }, 400);

  // Защита от спама: скрытое поле-ловушка и слишком быстрое заполнение.
  // Ботам отвечаем "успех", чтобы они не пробовали снова, но ничего не отправляем.
  if (clean(body.website, 200)) return json({ ok: true });
  // elapsedMs - сколько миллисекунд прошло с открытия страницы (считает браузер,
  // поэтому неверные часы на телефоне посетителя не мешают)
  const elapsed = Number(body.elapsedMs);
  if (!Number.isFinite(elapsed) || elapsed < MIN_FILL_MS) return json({ ok: true });

  // Обязательные поля
  const name = clean(body.name, 60);
  const phoneDigits = clean(body.phone, 40).replace(/\D/g, '');
  if (!name) return json({ ok: false, error: 'Укажите имя' }, 400);
  if (!/^998\d{9}$/.test(phoneDigits)) return json({ ok: false, error: 'Укажите телефон в формате +998 XX XXX XX XX' }, 400);
  const d = phoneDigits;
  const phone = `+998 ${d.slice(3, 5)} ${d.slice(5, 8)} ${d.slice(8, 10)} ${d.slice(10, 12)}`;

  // Необязательные поля
  let date = clean(body.date, 10);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  date = m ? `${m[3]}.${m[2]}.${m[1]}` : '';
  const tm = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(body.time || ''));
  if (tm) date = date ? `${date}, начало в ${tm[0]}` : `начало в ${tm[0]}`;
  const event = EVENTS.includes(body.event) ? body.event : 'Другое';
  const hours = Math.round(Number(body.hours));
  const price = Math.round(Number(body.price));
  const timeText = hours >= 1 && hours <= 24 && price > 0 && price < 1e10
    ? `${hours} ${hoursWord(hours)} - ${formatNumber(price)} сум`
    : 'не выбрано';
  // Значения из формы -> понятный текст для Telegram
  const BRANDINGS = {
    'Только рамка': 'логотип на фото (бонус, бесплатно)',
    'Корпус и рамка': 'корпус + логотип на фото (+1 200 000 сум, уже в итоге)',
    'Без брендирования': 'без брендирования',
  };
  const branding = BRANDINGS[body.branding] || '';
  // Пожелания: сохраняем переносы строк, остальное чистим, не длиннее 500 символов
  const wishes = String(body.wishes || '')
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, ' ')
    .split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n')
    .slice(0, 500);
  const brand = clean(body.brand, 40);
  const tag = clean(body.tag, 40);
  const color = /^#[0-9a-f]{6}$/i.test(String(body.color || '')) ? String(body.color).toUpperCase() : '';
  let page = clean(body.page, 300);
  if (!/^https?:\/\//i.test(page)) page = '';

  const token = botToken(env);
  const chatId = String(env.TELEGRAM_CHAT_ID || '').trim();

  // Заявка из мини-приложения в Telegram-боте: проверяем подпись Telegram и узнаем, кто написал
  let tgUser = null;
  if (body.initData) {
    tgUser = await checkInitData(body.initData, token);
    if (!tgUser && !(isLocal(request.url) && !token)) {
      return json({ ok: false, error: 'Не удалось проверить Telegram. Закройте и снова откройте форму в боте' }, 403);
    }
  }
  let tgLine = '';
  if (tgUser) {
    const tgName = clean([tgUser.first_name, tgUser.last_name].filter(Boolean).join(' '), 60) || 'профиль';
    const uname = /^[A-Za-z0-9_]{4,32}$/.test(String(tgUser.username || '')) ? tgUser.username : '';
    tgLine = `Telegram: <a href="tg://user?id=${tgUser.id}">${esc(tgName)}</a>${uname ? ` (@${uname})` : ''}`;
  }

  const lines = [
    tgUser ? '📸 <b>Новая заявка из Telegram-бота</b>' : `📸 <b>Новая заявка с сайта ${esc(SITE_NAME)}</b>`,
    `Источник: ${tgUser ? 'Telegram-бот' : 'сайт'}`,
    `Имя: ${esc(name)}`,
    `Телефон: ${esc(phone)}`,
    `Дата: ${date ? esc(date) : 'не указана'}`,
    `Событие: ${esc(event)}`,
    `Время и итог: ${esc(timeText)}`,
  ];
  if (branding) lines.push(`Брендирование: ${esc(branding)}`);
  if (brand || color) lines.push(`Бренд: ${esc(brand || '-')}${color ? ` / цвет ${esc(color)}` : ''}`);
  if (tag) lines.push(`Хэштег: ${esc(tag)}`);
  if (wishes) lines.push(`Пожелания: ${esc(wishes)}`);
  if (tgLine) lines.push(tgLine);
  if (page && !tgUser) lines.push(`Страница: ${esc(page)}`);
  const text = lines.join('\n');

  if (!token || !chatId) {
    if (isLocal(request.url)) {
      console.log('[ТЕСТОВЫЙ РЕЖИМ] Заявка (в Telegram не отправлена):\n' + text);
      return json({ ok: true, test: true });
    }
    // Называем только ИМЕНА пустых переменных (значения никогда не показываем)
    const missing = [!token && 'TELEGRAM_BOT_TOKEN', !chatId && 'TELEGRAM_CHAT_ID'].filter(Boolean);
    console.error('Не заданы переменные:', missing.join(', '));
    return json({ ok: false, error: 'Отправка временно не настроена', missing }, 500);
  }

  // В TELEGRAM_CHAT_ID можно вписать несколько получателей через запятую:
  // например "123456789, 987654321, -1001234567890" - заявка придет каждому.
  const chatIds = chatId.split(/[\s,;]+/).filter(Boolean).slice(0, 10);
  // Ждем Telegram не дольше 10 секунд: если он молчит, посетитель сразу увидит кнопку "Написать в Telegram",
  // а не бесконечное "Отправляем..."
  const TG_TIMEOUT_MS = 10000;
  const results = await Promise.all(chatIds.map(async (id) => {
    try {
      const tg = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: id, text, parse_mode: 'HTML', disable_web_page_preview: true }),
        signal: AbortSignal.timeout(TG_TIMEOUT_MS),
      });
      const data = await tg.json().catch(() => ({}));
      if (tg.ok && data.ok) return null;
      // Описание ошибки от Telegram (например "chat not found") - без токена, его можно показывать
      return clean(data.description || `HTTP ${tg.status}`, 150);
    } catch (err) {
      const name = err && err.name;
      if (name === 'TimeoutError' || name === 'AbortError') return `Telegram не ответил за ${TG_TIMEOUT_MS / 1000} сек`;
      return clean(`нет связи с Telegram (${name || 'ошибка'}: ${err && err.message ? err.message : ''})`, 150);
    }
  }));
  const failed = results.map((r, i) => (r ? `получатель ${i + 1}: ${r}` : null)).filter(Boolean);
  if (failed.length) console.error('Telegram ответил ошибкой:', failed.join('; '));
  // Успех, если заявка дошла хотя бы до одного получателя
  if (failed.length === chatIds.length) {
    return json({ ok: false, error: 'Не удалось отправить в Telegram', detail: failed.join('; ') }, 502);
  }
  // Клиенту из бота - короткое подтверждение в чат с ботом (если не дошло - не страшно, заявка уже у нас)
  if (tgUser) {
    const reply = `Спасибо, ${esc(name)}! Заявка принята ✅\n${esc(timeText)}${date ? `, ${esc(date)}` : ''}\n\nМы скоро свяжемся с вами. Если удобнее - напишите менеджеру: @A7i77`;
    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: tgUser.id, text: reply, parse_mode: 'HTML' }),
      signal: AbortSignal.timeout(5000),
    }).catch(() => {});
  }
  return failed.length ? json({ ok: true, warnings: failed }) : json({ ok: true });
}

/* Любой другой метод (GET и т.д.) - отказ */
export function onRequest() {
  return json({ ok: false, error: 'Используйте POST' }, 405);
}
