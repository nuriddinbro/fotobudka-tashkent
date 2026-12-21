/* Цены для Telegram: форма заявки в боте (tg/) и приветствие бота на /start (сервер берет копию этого файла).
   На самом сайте цены - в начале public/script.js. Меняете цены - поправьте в обоих местах. */
export const PRICES = { 2: 1800000, 3: 2400000, 4: 3000000, 5: 3600000, 6: 4200000, 7: 4900000, 8: 5700000 };
export const BODY_BRANDING_PRICE = 1200000;
export const MANAGER = 'A7i77'; // Telegram менеджера, без @

export const formatNumber = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
export function hoursWord(n) {
  const a = n % 100, b = n % 10;
  if (a >= 11 && a <= 14) return 'часов';
  if (b === 1) return 'час';
  if (b >= 2 && b <= 4) return 'часа';
  return 'часов';
}
