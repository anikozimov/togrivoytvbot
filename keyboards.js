import { Markup } from 'telegraf';

export const MENU_BUTTONS = {
  SHOP: '💎 Pullik kurslar',
  MY_PURCHASES: '🛍 Xaridlarim',
  POLL: '📊 Keyingi video mavzusi',
  IDEA: "💡 G'oya yuborish",
  ABOUT: 'ℹ️ Kanal haqida',
  CANCEL: '❌ Bekor qilish',
};

export function formatPrice(amount, currency = "so'm") {
  return `${Number(amount).toLocaleString('uz-UZ')} ${currency}`;
}

export function mainMenuKeyboard() {
  return Markup.keyboard([
    [MENU_BUTTONS.SHOP, MENU_BUTTONS.MY_PURCHASES],
    [MENU_BUTTONS.POLL, MENU_BUTTONS.IDEA],
    [MENU_BUTTONS.ABOUT],
  ]).resize();
}

export function cancelKeyboard() {
  return Markup.keyboard([[MENU_BUTTONS.CANCEL]]).resize().oneTime();
}

export function subscriptionKeyboard(channelUsername) {
  const cleanChannel = channelUsername.replace(/^@/, '');
  const channelUrl = `https://t.me/${cleanChannel}`;

  return Markup.inlineKeyboard([
    [Markup.button.url("📢 Kanalga obuna bo'lish", channelUrl)],
    [Markup.button.callback('✅ Obunani tekshirish', 'check_sub')],
  ]);
}

export function productsListKeyboard(products) {
  const rows = products.map((prod) => [
    Markup.button.callback(
      `${prod.title} — ${formatPrice(prod.price, prod.currency)}`,
      `prod:${prod.id}`
    ),
  ]);
  return Markup.inlineKeyboard(rows);
}

export function productDetailKeyboard(product) {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback(
        `💳 Sotib olish (${formatPrice(product.price, product.currency)})`,
        `buy:${product.id}`
      ),
    ],
    [Markup.button.callback('⬅️ Kurslarga qaytish', 'back_to_shop')],
  ]);
}

export function adminOrderApprovalKeyboard(orderId) {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback('✅ Tasdiqlash', `approve_ord:${orderId}`),
      Markup.button.callback('❌ Rad etish', `reject_ord:${orderId}`),
    ],
  ]);
}

export function purchasesListKeyboard(orders) {
  const rows = orders.map((ord) => [
    Markup.button.callback(`📥 ${ord.productTitle}`, `claim:${ord.productId}`),
  ]);
  return Markup.inlineKeyboard(rows);
}

export function pollKeyboard(poll) {
  const rows = poll.options.map((opt) => [
    Markup.button.callback(`${opt.text} (${opt.votes.length})`, `vote:${opt.id}`),
  ]);
  return Markup.inlineKeyboard(rows);
}

export function adminMenuKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback('📈 Statistika', 'admin_stats')],
    [Markup.button.callback("📣 E'lon yuborish (Broadcast)", 'admin_broadcast')],
    [
      Markup.button.callback("💎 Mahsulot qo'shish", 'admin_add_prod'),
      Markup.button.callback("🗑 Mahsulot o'chirish", 'admin_del_prod'),
    ],
    [Markup.button.callback('🗳 Ovoz berishni yangilash', 'admin_poll')],
  ]);
}

export function adminDeleteProductsKeyboard(products) {
  const rows = products.map((prod) => [
    Markup.button.callback(
      `🗑 ${prod.title} (${formatPrice(prod.price, prod.currency)})`,
      `del_prod:${prod.id}`
    ),
  ]);
  rows.push([Markup.button.callback('⬅️ Admin panelga qaytish', 'admin_back')]);
  return Markup.inlineKeyboard(rows);
}

export function adminBackKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback('⬅️ Admin panelga qaytish', 'admin_back')],
  ]);
}

export function adminCancelKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback('❌ Bekor qilish', 'admin_cancel')],
  ]);
}
