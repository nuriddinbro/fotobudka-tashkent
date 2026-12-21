# Fotobudka Tashkent - сайт аренды фотобудки в Ташкенте

(Рабочее название; как поменять - раздел «Название» ниже.)

Обычный статический сайт (HTML + CSS + JavaScript) на Cloudflare Pages.
Заявки с сайта приходят в Telegram через функцию `functions/api/lead.js`.

## Что где лежит

| Папка / файл | Что это |
|---|---|
| `public/index.html` | Все тексты страницы |
| `public/styles.css` | Внешний вид (цвета - в самом начале файла) |
| `public/script.js` | Интерактив. **В начале файла - все настройки**: название, Instagram, цены, бренды, цвета, темы рамок. Цена брендирования корпуса - `BODY_BRANDING_PRICE` |
| `public/fx.js` | Плавная прокрутка (Lenis) и анимации при прокрутке (GSAP) |
| `public/bg.js`, `bggrid.js` | Фон: сетка с искрами (по умолчанию). `bg3d.js` - запасной фон из кубиков (адрес `?bg=cubes`, вернуть - `?bg=grid`) |
| `public/img/` | Сжатые фото (делаются автоматически, руками не править) |
| `originals/` | Исходные фото в хорошем качестве |
| `functions/api/lead.js` | Отправка заявок в Telegram (с сайта и из бота; заявки из бота проверяются по подписи Telegram) |
| `public/tg/` | Форма заявки внутри Telegram-бота (Mini App). Цены для бота - `public/tg/prices.mjs` |
| `server/` | Свой сервер (папка хранится только у владельца, не в GitHub): `lead-server.mjs` (заявки + ответы бота из `tg-bot.mjs`), nginx, `set-telegram.sh` (токен), `tg-setup.sh` (кнопка и /start в боте) |
| `tools/build_images.py` | Сжимает фото из `originals/` в `public/img/` |
| `tools/dev_server.py` | Простой просмотр сайта на своем компьютере |

После любой правки: сохраните файл, отправьте изменения в GitHub (через GitHub Desktop: **Commit** → **Push**) - Cloudflare сам обновит сайт за 1-2 минуты.

## Как поменять...

### Тексты
Откройте `public/index.html` (удобно в VS Code), найдите нужную фразу через **Ctrl+F** и замените. Теги вокруг текста (`<p>`, `<span>` и т.п.) не трогайте.

### Цены
`public/script.js`, в начале файла:
```js
const PRICES = { 2: 1800000, 3: 2400000, 4: 3000000, 5: 3600000, 6: 4200000, 7: 4900000, 8: 5700000 };  // часы: цена

```
Брендирование корпуса: `const BODY_BRANDING_PRICE = 1200000;` (логотип на фото - бесплатно, бонус). Если меняете - поправьте и тексты «1 200 000» в `public/index.html` и строку в `functions/api/lead.js`.
Те же цены - в `public/tg/prices.mjs` (форма и приветствие в Telegram-боте; на сервер копия кладется в `/opt/fotobudka/prices.mjs`).
Также поправьте в `public/index.html` фразу «Каждый следующий час - от 600 000 сум», цену «от 1 800 000» (описания, картинка og-image.jpg) и стартовые числа «3 000 000» (то, что видно до загрузки скрипта).

### Ссылку на Instagram
`public/script.js`, строка `const INSTAGRAM_URL = 'https://www.instagram.com/fotobudka_tashkent';`.

### Название PIXO
1. `public/script.js` → `const BRAND_NAME = 'Fotobudka Tashkent';` (логотип, фотополоска, подвал).
2. `public/index.html` → блок в самом верху (`<title>`, описания для соцсетей, schema.org) - замените PIXO через **Ctrl+H**.
3. `functions/api/lead.js` → `const SITE_NAME = 'Fotobudka Tashkent';` (заголовок сообщения в Telegram).
4. Картинка для соцсетей: в `tools/build_images.py` строка `BRAND = "Fotobudka Tashkent"`, затем запустите скрипт (см. «Фото»).

### Бренды и логотипы
`public/script.js`, список `BRANDS`. Чтобы вместо названия показать логотип:
1. Положите файл (лучше SVG или PNG с прозрачным фоном) в `public/img/brands/`, например `kfc.svg`.
2. В нужной строке впишите `logo: 'img/brands/kfc.svg'`.

Бегущая строка с брендами - в `public/index.html` (ищите `marquee__list`, там два одинаковых списка - меняйте оба).

### Фото
1. Положите новое фото в `originals/gallery/` (для галереи) или `originals/strip/` (маленькие кадры).
2. Запустите (нужен Python и `pip install pillow`):
   ```bash
   python tools/build_images.py
   ```
3. Для галереи: в `public/index.html` скопируйте один блок `<li class="card">…</li>` и поменяйте в нем имя файла (везде), подпись и описание `alt`.

## Проверка на своем компьютере

Быстрый просмотр (без Node.js), заявки печатаются в окне:
```bash
python tools/dev_server.py
```
Откройте http://localhost:8788

Полная проверка вместе с настоящей функцией (нужен Node.js):
```bash
npx wrangler pages dev public
```
Если переменных Telegram нет - функция работает в тестовом режиме (пишет заявку в лог). Чтобы проверить с настоящим ботом, скопируйте `.dev.vars.example` в `.dev.vars` и впишите токен и chat_id (файл не попадает в GitHub).

## Настройки Cloudflare Pages
- Framework preset: **None**
- Build command: *(пусто)*
- Build output directory: **public**
- Переменные (Settings → Variables and Secrets, тип **Secret**): `TELEGRAM_BOT_TOKEN` (токен вида `123456789:AAH...`), `TELEGRAM_CHAT_ID` (один или несколько ID через запятую, например `123456789, 987654321` - заявка придет каждому; каждый получатель должен один раз нажать Start у бота). После добавления - **Deployments → Retry deployment**.

Важно: на настоящем сайте без этих переменных форма покажет «Не удалось отправить. Напишите нам в Telegram» - заявки молча не теряются.

## Домены
- Главный адрес: **fotobudkatashkent.uz**. Запасной: **fotobudki.uz** (первый домен сайта) - его тоже обязательно продлевать, по нему сайт уже есть в поиске.
- Оба куплены в ahost.uz. NS-серверы у регистратора: `aitana.ns.cloudflare.com`, `tadeo.ns.cloudflare.com` (DNSSEC выключен).
- DNS обоих доменов управляется в Cloudflare (бесплатный план). Там же TXT-записи для подтверждения в Google Search Console и Яндекс Вебмастере - их не удалять.
- Cloudflare → проект Pages → **Custom domains**: подключены оба домена и их `www`.
- `functions/_middleware.js` перекидывает www, fotobudki.uz и fotobudka-tashkent.pages.dev на главный адрес (на ту же страницу).
- Адрес сайта прописан в `public/index.html` (верхний блок), `public/robots.txt`, `public/sitemap.xml`, `functions/_middleware.js` и на картинке для соцсетей (`tools/build_images.py`, строка `SITE`).
