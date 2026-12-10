import {
  attachOrderReceipt,
  createOrder,
  getAllProducts,
  getOrderById,
  getProductById,
  getUserPaidOrders,
  updateOrderStatus,
} from './db.js';
import {
  MENU_BUTTONS,
  adminOrderApprovalKeyboard,
  cancelKeyboard,
  formatPrice,
  mainMenuKeyboard,
  productDetailKeyboard,
  productsListKeyboard,
  purchasesListKeyboard,
} from './keyboards.js';

function escapeHtml(text = '') {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

export async function deliverProductContent(telegram, chatId, product) {
  const caption = `🎁 <b>${escapeHtml(product.title)}</b>\n\n${escapeHtml(
    product.description
  )}`;

  try {
    if (product.type === 'document') {
      await telegram.sendDocument(chatId, product.fileIdOrUrl, {
        caption,
        parse_mode: 'HTML',
      });
    } else if (product.type === 'video') {
      await telegram.sendVideo(chatId, product.fileIdOrUrl, {
        caption,
        parse_mode: 'HTML',
      });
    } else {
      await telegram.sendMessage(
        chatId,
        `${caption}\n\n🔗 Material havolasi: ${escapeHtml(product.fileIdOrUrl)}`,
        {
          parse_mode: 'HTML',
          link_preview_options: { is_disabled: false },
        }
      );
    }
  } catch (err) {
    console.error(`Mahsulotni yuborishda xatolik (${product.id}):`, err.message);
    await telegram.sendMessage(
      chatId,
      "❌ Materialni yuborishda texnik xatolik yuz berdi. Iltimos, adminga murojaat qiling."
    );
  }
}

export function registerPaymentHandlers(bot, userStates, { cardNumber, cardHolder, adminId }) {
  async function showShop(ctx, edit = false) {
    const products = await getAllProducts();
    if (products.length === 0) {
      const msg = '📭 Hozircha sotuvda pullik kurslar mavjud emas.';
      return edit ? ctx.editMessageText(msg) : ctx.reply(msg);
    }

    const text =
      "💎 <b>To'g'rivoyTV Pullik Kurslari va Materiallari</b>\n\nO'zingizga kerakli kursni tanlang:";
    const extra = { parse_mode: 'HTML', ...productsListKeyboard(products) };
    return edit ? ctx.editMessageText(text, extra) : ctx.reply(text, extra);
  }

  bot.action(/^prod:(.+)$/, async (ctx) => {
    const product = await getProductById(ctx.match[1]);
    if (!product) return ctx.answerCbQuery('Mahsulot topilmadi', { show_alert: true });

    await ctx.answerCbQuery();
    await ctx.editMessageText(
      `💎 <b>${escapeHtml(product.title)}</b>\n\n` +
        `${escapeHtml(product.description)}\n\n` +
        `💰 Narxi: <b>${escapeHtml(formatPrice(product.price, product.currency))}</b>`,
      {
        parse_mode: 'HTML',
        ...productDetailKeyboard(product),
      }
    );
  });

  bot.action('back_to_shop', async (ctx) => {
    await ctx.answerCbQuery();
    await showShop(ctx, true);
  });

  // 1. Sotib olish tugmasi -> karta raqamini ko'rsatish va chek kutish
  bot.action(/^buy:(.+)$/, async (ctx) => {
    const product = await getProductById(ctx.match[1]);
    if (!product) return ctx.answerCbQuery('Mahsulot topilmadi', { show_alert: true });

    if (!cardNumber) {
      return ctx.answerCbQuery("⚠️ Karta raqami sozlanmagan (.env ni tekshiring).", {
        show_alert: true,
      });
    }

    await ctx.answerCbQuery();

    const order = await createOrder({
      userId: ctx.from.id,
      username: ctx.from.username || '',
      firstName: ctx.from.first_name || '',
      productId: product.id,
      productTitle: product.title,
      amount: product.price,
      currency: product.currency,
    });

    userStates.set(ctx.from.id, { type: 'awaiting_receipt', orderId: order.id });

    await ctx.reply(
      `💳 <b>To'lov ma'lumotlari</b>\n\n` +
        `📦 Kurs: <b>${escapeHtml(product.title)}</b>\n` +
        `💰 To'lov summasi: <b>${escapeHtml(formatPrice(product.price, product.currency))}</b>\n\n` +
        `👇 Quyidagi kartaga o'tkazma qiling (nusxalash uchun karta raqamining ustiga bosing):\n` +
        `💳 Karta: <code>${escapeHtml(cardNumber)}</code>\n` +
        `👤 Karta egasi: <b>${escapeHtml(cardHolder)}</b>\n\n` +
        `📸 <b>To'lovni amalga oshirgach, chek rasmini (skrinshot) yoki PDF chekni shu yerga yuboring!</b>`,
      {
        parse_mode: 'HTML',
        ...cancelKeyboard(),
      }
    );
  });

  // 2. Admin chekni tasdiqlashi
  bot.action(/^approve_ord:(.+)$/, async (ctx) => {
    if (ctx.from?.id !== adminId) {
      return ctx.answerCbQuery("⛔ Faqat admin tasdiqlashi mumkin!", { show_alert: true });
    }

    const orderId = ctx.match[1];
    const order = await getOrderById(orderId);
    if (!order) {
      return ctx.answerCbQuery('Buyurtma topilmadi.', { show_alert: true });
    }
    if (order.status === 'paid') {
      return ctx.answerCbQuery('Bu buyurtma allaqachon tasdiqlangan.', { show_alert: true });
    }

    const updated = await updateOrderStatus(orderId, 'paid');
    if (!updated) {
      return ctx.answerCbQuery('Bu buyurtma allaqachon tasdiqlangan.', { show_alert: true });
    }
    await ctx.answerCbQuery('✅ To‘lov tasdiqlandi!');

    // Admin xabaridagi tugmalarni olib tashlash va holatni yangilash
    const oldCaption = ctx.callbackQuery.message?.caption || ctx.callbackQuery.message?.text || '';
    try {
      await ctx.editMessageCaption(
        `${escapeHtml(oldCaption)}\n\n✅ <b>TASDIQLANDI</b> (Admin: ${escapeHtml(ctx.from.first_name || '')})`,
        { parse_mode: 'HTML' }
      );
    } catch {
      // Agar matnli xabar bo'lsa
    }

    // Foydalanuvchiga kursni darhol yuborish
    const product = await getProductById(order.productId);
    try {
      await ctx.telegram.sendMessage(
        order.userId,
        `🎉 <b>Tabriklaymiz! To'lovingiz tasdiqlandi!</b>\n\n` +
          `📦 Kurs: <b>${escapeHtml(order.productTitle)}</b>\n` +
          `🧾 Buyurtma: <code>${escapeHtml(order.id)}</code>\n\n` +
          `Quyida kurs materialini olishingiz mumkin:`,
        { parse_mode: 'HTML', ...mainMenuKeyboard() }
      );
      if (product) {
        await deliverProductContent(ctx.telegram, order.userId, product);
      }
    } catch (err) {
      console.error(`Tasdiqlangan kursni yuborishda xatolik (user ${order.userId}):`, err.message);
    }
  });

  // 3. Admin chekni rad etishi
  bot.action(/^reject_ord:(.+)$/, async (ctx) => {
    if (ctx.from?.id !== adminId) {
      return ctx.answerCbQuery("⛔ Faqat admin rad etishi mumkin!", { show_alert: true });
    }

    const orderId = ctx.match[1];
    const order = await getOrderById(orderId);
    if (!order) {
      return ctx.answerCbQuery('Buyurtma topilmadi.', { show_alert: true });
    }
    if (order.status === 'paid') {
      return ctx.answerCbQuery("Allaqachon tasdiqlangan buyurtmani rad etib bo'lmaydi.", {
        show_alert: true,
      });
    }

    await updateOrderStatus(orderId, 'rejected');
    await ctx.answerCbQuery('❌ Chek rad etildi');

    const oldCaption = ctx.callbackQuery.message?.caption || ctx.callbackQuery.message?.text || '';
    try {
      await ctx.editMessageCaption(
        `${escapeHtml(oldCaption)}\n\n❌ <b>RAD ETILDI</b> (Admin: ${escapeHtml(ctx.from.first_name || '')})`,
        { parse_mode: 'HTML' }
      );
    } catch {
      // E'tiborsiz qoldirish
    }

    try {
      await ctx.telegram.sendMessage(
        order.userId,
        `❌ <b>Kechirasiz, to'lov chekingiz tasdiqlanmadi.</b>\n\n` +
          `Buyurtma: <code>${escapeHtml(order.id)}</code>\n` +
          `Agar xatolik bo'lgan deb hisoblasangiz, to'g'ri chek rasmini qayta yuboring yoki adminga murojaat qiling.`,
        { parse_mode: 'HTML', ...mainMenuKeyboard() }
      );
    } catch (err) {
      console.error(`Rad etish xabarini yuborishda xatolik (user ${order.userId}):`, err.message);
    }
  });

  // 4. Xaridlarim ro'yxati va qayta yuklab olish
  bot.action(/^claim:(.+)$/, async (ctx) => {
    const productId = ctx.match[1];
    const paidOrders = await getUserPaidOrders(ctx.from.id);
    if (!paidOrders.some((o) => o.productId === productId)) {
      return ctx.answerCbQuery("⛔ Siz bu kursni sotib olmagansiz.", { show_alert: true });
    }

    const product = await getProductById(productId);
    if (!product) return ctx.answerCbQuery('Mahsulot topilmadi.', { show_alert: true });

    await ctx.answerCbQuery('📥 Yuborilmoqda...');
    await deliverProductContent(ctx.telegram, ctx.from.id, product);
  });

  async function showMyPurchases(ctx) {
    const orders = await getUserPaidOrders(ctx.from.id);
    if (orders.length === 0) {
      return ctx.reply("🛍 Sizda hali tasdiqlangan xaridlar yo'q.");
    }

    const uniqueOrders = [];
    const seen = new Set();
    for (const ord of orders) {
      if (!seen.has(ord.productId)) {
        seen.add(ord.productId);
        uniqueOrders.push(ord);
      }
    }

    await ctx.reply(
      '🛍 <b>Sizning xaridlaringiz:</b>\n\nQayta yuklab olish uchun kerakli kursni tanlang:',
      { parse_mode: 'HTML', ...purchasesListKeyboard(uniqueOrders) }
    );
  }

  // 5. Foydalanuvchi chek yuborganda ishlaydigan handler
  async function handleReceiptMessage(ctx) {
    const state = userStates.get(ctx.from.id);
    if (!state || state.type !== 'awaiting_receipt') return false;

    const text = ctx.message?.text?.trim();
    if (text === MENU_BUTTONS.CANCEL) {
      userStates.delete(ctx.from.id);
      await ctx.reply("❌ To'lov bekor qilindi.", mainMenuKeyboard());
      return true;
    }

    let receiptType = null;
    let receiptFileId = null;

    if (ctx.message?.photo?.length) {
      receiptType = 'photo';
      receiptFileId = ctx.message.photo.at(-1).file_id;
    } else if (ctx.message?.document) {
      receiptType = 'document';
      receiptFileId = ctx.message.document.file_id;
    } else {
      await ctx.reply(
        "❗ Iltimos, to'lov chekining <b>rasmini (skrinshot)</b> yoki <b>PDF faylini</b> yuboring (yoki «❌ Bekor qilish» tugmasini bosing).",
        { parse_mode: 'HTML' }
      );
      return true;
    }

    const order = await attachOrderReceipt(state.orderId, {
      receiptFileId,
      receiptType,
    });
    userStates.delete(ctx.from.id);

    if (!order) {
      await ctx.reply('❌ Buyurtma topilmadi. Qaytadan urinib ko‘ring.', mainMenuKeyboard());
      return true;
    }

    await ctx.reply(
      "✅ <b>Chekingiz qabul qilindi va adminga yuborildi!</b>\n\nAdmin tekshirib tasdiqlashi bilan kurs materiali sizga avtomatik yuboriladi.",
      { parse_mode: 'HTML', ...mainMenuKeyboard() }
    );

    const userTag = ctx.from.username ? `@${ctx.from.username}` : "username yo'q";
    const adminCaption =
      `🧾 <b>Yangi to'lov cheki keldi!</b>\n\n` +
      `👤 Xaridor: ${escapeHtml(ctx.from.first_name || '')} (${escapeHtml(userTag)})\n` +
      `🆔 ID: <code>${ctx.from.id}</code>\n` +
      `📦 Kurs: <b>${escapeHtml(order.productTitle)}</b>\n` +
      `💰 Summa: <b>${escapeHtml(formatPrice(order.amount, order.currency))}</b>\n` +
      `🔖 Buyurtma: <code>${escapeHtml(order.id)}</code>`;

    try {
      if (receiptType === 'photo') {
        await ctx.telegram.sendPhoto(adminId, receiptFileId, {
          caption: adminCaption,
          parse_mode: 'HTML',
          ...adminOrderApprovalKeyboard(order.id),
        });
      } else {
        await ctx.telegram.sendDocument(adminId, receiptFileId, {
          caption: adminCaption,
          parse_mode: 'HTML',
          ...adminOrderApprovalKeyboard(order.id),
        });
      }
    } catch (err) {
      console.error("Adminga chek yuborishda xatolik:", err.message);
    }

    return true;
  }

  return { showShop, showMyPurchases, handleReceiptMessage };
}
