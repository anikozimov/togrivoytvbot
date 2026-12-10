import {
  addProduct,
  deleteProduct,
  getAllProducts,
  getAllUsers,
  getStats,
  markUserBlocked,
  setPoll,
} from './db.js';
import {
  adminBackKeyboard,
  adminCancelKeyboard,
  adminDeleteProductsKeyboard,
  adminMenuKeyboard,
  formatPrice,
} from './keyboards.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function escapeHtml(text = '') {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function formatStatsMessage(stats) {
  const lines = [
    '📊 <b>Bot statistikasi</b>\n',
    `👥 Jami foydalanuvchilar: <b>${stats.totalUsers}</b>`,
    `✅ Faol foydalanuvchilar: <b>${stats.activeUsers}</b>`,
    `🚫 Bloklaganlar: <b>${stats.blockedUsers}</b>`,
    `💡 Yuborilgan g'oyalar: <b>${stats.totalIdeas}</b>`,
    `💎 Pullik kurslar: <b>${stats.totalProducts}</b>`,
    `✅ Tasdiqlangan to'lovlar: <b>${stats.paidOrdersCount}</b>`,
    `⏳ Kutilayotgan cheklar: <b>${stats.pendingApprovals}</b>`,
    `💰 Jami tushum: <b>${escapeHtml(formatPrice(stats.totalRevenue, "so'm"))}</b>\n`,
  ];

  if (stats.poll && stats.poll.options.length > 0) {
    const totalVotes = stats.poll.options.reduce((sum, opt) => sum + opt.votes.length, 0);
    lines.push(`🗳 <b>Joriy ovoz berish:</b> ${escapeHtml(stats.poll.question)}`);
    for (const opt of stats.poll.options) {
      const pct = totalVotes > 0 ? Math.round((opt.votes.length / totalVotes) * 100) : 0;
      lines.push(`• ${escapeHtml(opt.text)} — <b>${opt.votes.length}</b> (${pct}%)`);
    }
    lines.push(`Jami ovozlar: <b>${totalVotes}</b>`);
  } else {
    lines.push('🗳 Faol ovoz berish mavjud emas.');
  }

  return lines.join('\n');
}

export function registerAdminHandlers(bot, adminId, userStates) {
  const adminSessions = new Map();
  const isAdmin = (ctx) => ctx.from?.id === adminId;

  bot.command('admin', async (ctx) => {
    if (!isAdmin(ctx)) {
      await ctx.reply("⛔ Kechirasiz, bu bo'lim faqat kanal admini uchun.");
      return;
    }
    adminSessions.delete(adminId);
    userStates.delete(adminId);
    await ctx.reply("🛠 <b>To'g'rivoyTV Admin Paneli</b>\nKerakli bo'limni tanlang:", {
      parse_mode: 'HTML',
      ...adminMenuKeyboard(),
    });
  });

  bot.action('admin_back', async (ctx) => {
    if (!isAdmin(ctx)) return ctx.answerCbQuery("⛔ Ruxsat yo'q", { show_alert: true });
    adminSessions.delete(adminId);
    await ctx.answerCbQuery();
    await ctx.editMessageText("🛠 <b>To'g'rivoyTV Admin Paneli</b>\nKerakli bo'limni tanlang:", {
      parse_mode: 'HTML',
      ...adminMenuKeyboard(),
    });
  });

  bot.action('admin_cancel', async (ctx) => {
    if (!isAdmin(ctx)) return ctx.answerCbQuery("⛔ Ruxsat yo'q", { show_alert: true });
    adminSessions.delete(adminId);
    await ctx.answerCbQuery('Bekor qilindi');
    await ctx.editMessageText("❌ Amal bekor qilindi.\n\n🛠 <b>Admin Paneli</b>:", {
      parse_mode: 'HTML',
      ...adminMenuKeyboard(),
    });
  });

  bot.action('admin_stats', async (ctx) => {
    if (!isAdmin(ctx)) return ctx.answerCbQuery("⛔ Ruxsat yo'q", { show_alert: true });
    await ctx.answerCbQuery();
    const stats = await getStats();
    await ctx.editMessageText(formatStatsMessage(stats), {
      parse_mode: 'HTML',
      ...adminBackKeyboard(),
    });
  });

  bot.action('admin_broadcast', async (ctx) => {
    if (!isAdmin(ctx)) return ctx.answerCbQuery("⛔ Ruxsat yo'q", { show_alert: true });
    await ctx.answerCbQuery();
    adminSessions.set(adminId, { step: 'broadcast_await_msg' });
    await ctx.editMessageText(
      "📣 <b>E'lon yuborish (Broadcast)</b>\n\nBarcha foydalanuvchilarga yuboriladigan xabarni (matn, rasm yoki video) yuboring:",
      { parse_mode: 'HTML', ...adminCancelKeyboard() }
    );
  });

  bot.action('admin_add_prod', async (ctx) => {
    if (!isAdmin(ctx)) return ctx.answerCbQuery("⛔ Ruxsat yo'q", { show_alert: true });
    await ctx.answerCbQuery();
    adminSessions.set(adminId, { step: 'prod_title', data: { currency: "so'm" } });
    await ctx.editMessageText(
      "💎 <b>Yangi pullik kurs/mahsulot qo'shish</b>\n\n1-qadam: Kurs nomini kiriting:",
      { parse_mode: 'HTML', ...adminCancelKeyboard() }
    );
  });

  bot.action('admin_del_prod', async (ctx) => {
    if (!isAdmin(ctx)) return ctx.answerCbQuery("⛔ Ruxsat yo'q", { show_alert: true });
    await ctx.answerCbQuery();
    const products = await getAllProducts();
    if (products.length === 0) {
      return ctx.editMessageText("📭 Hozircha pullik mahsulotlar mavjud emas.", adminBackKeyboard());
    }
    await ctx.editMessageText("🗑 <b>O'chirmoqchi bo'lgan mahsulotni tanlang:</b>", {
      parse_mode: 'HTML',
      ...adminDeleteProductsKeyboard(products),
    });
  });

  bot.action(/^del_prod:(.+)$/, async (ctx) => {
    if (!isAdmin(ctx)) return ctx.answerCbQuery("⛔ Ruxsat yo'q", { show_alert: true });
    const removed = await deleteProduct(ctx.match[1]);
    if (!removed) return ctx.answerCbQuery('Mahsulot topilmadi', { show_alert: true });

    await ctx.answerCbQuery(`🗑 "${removed.title}" o'chirildi`);
    const remaining = await getAllProducts();
    if (remaining.length === 0) {
      return ctx.editMessageText("✅ Mahsulot o'chirildi. Boshqa mahsulot qolmadi.", adminBackKeyboard());
    }
    await ctx.editMessageText("🗑 <b>O'chirmoqchi bo'lgan mahsulotni tanlang:</b>", {
      parse_mode: 'HTML',
      ...adminDeleteProductsKeyboard(remaining),
    });
  });

  bot.action('admin_poll', async (ctx) => {
    if (!isAdmin(ctx)) return ctx.answerCbQuery("⛔ Ruxsat yo'q", { show_alert: true });
    await ctx.answerCbQuery();
    adminSessions.set(adminId, { step: 'poll_question', data: {} });
    await ctx.editMessageText(
      "🗳 <b>Ovoz berishni yangilash</b>\n\n1-qadam: Yangi so'rovnoma savolini yuboring:",
      { parse_mode: 'HTML', ...adminCancelKeyboard() }
    );
  });

  return async function handleAdminMessage(ctx) {
    if (!isAdmin(ctx)) return false;
    const session = adminSessions.get(adminId);
    if (!session) return false;

    const text = ctx.message?.text?.trim();
    if (text === '❌ Bekor qilish') {
      adminSessions.delete(adminId);
      await ctx.reply('❌ Amal bekor qilindi.', adminMenuKeyboard());
      return true;
    }

    if (session.step === 'broadcast_await_msg') {
      if (!(ctx.message?.text || ctx.message?.photo || ctx.message?.video)) {
        await ctx.reply('❗ Iltimos, matn, rasm yoki video yuboring.', adminCancelKeyboard());
        return true;
      }

      adminSessions.delete(adminId);
      const targets = (await getAllUsers()).filter((u) => !u.isBlocked);
      await ctx.reply(`⏳ Xabar yuborish boshlandi... Qabul qiluvchilar: ${targets.length} ta.`);

      const adminChatId = ctx.chat.id;
      const sourceMessageId = ctx.message.message_id;
      const telegram = ctx.telegram;

      // Telegraf handler timeout (90s) ga tushmasligi va boshqa xabarlarni
      // bloklamasligi uchun broadcast fon rejimida ishlaydi.
      (async () => {
        let sent = 0;
        let blocked = 0;
        let failed = 0;

        for (const user of targets) {
          try {
            await telegram.copyMessage(user.id, adminChatId, sourceMessageId);
            sent += 1;
          } catch (err) {
            const code = err?.response?.error_code ?? err?.code;
            if (code === 403) {
              blocked += 1;
              await markUserBlocked(user.id, true);
            } else {
              failed += 1;
            }
          }
          await sleep(50);
        }

        await telegram.sendMessage(
          adminChatId,
          `✅ <b>Broadcast yakunlandi!</b>\n\n📨 Yuborildi: <b>${sent}</b>\n🚫 Bloklagan: <b>${blocked}</b>\n⚠️ Xatolik: <b>${failed}</b>`,
          { parse_mode: 'HTML', ...adminMenuKeyboard() }
        );
      })().catch((err) => console.error('Broadcast xatoligi:', err));

      return true;
    }

    if (session.step === 'prod_title') {
      if (!text) return ctx.reply('❗ Kurs nomini kiriting.'), true;
      session.data.title = text;
      session.step = 'prod_description';
      await ctx.reply('2-qadam: Kurs tavsifini kiriting:', adminCancelKeyboard());
      return true;
    }

    if (session.step === 'prod_description') {
      if (!text) return ctx.reply('❗ Kurs tavsifini kiriting.'), true;
      session.data.description = text;
      session.step = 'prod_price';
      await ctx.reply(
        "3-qadam: Narxini raqamda kiriting (so'mda, masalan: <code>50000</code>):",
        { parse_mode: 'HTML', ...adminCancelKeyboard() }
      );
      return true;
    }

    if (session.step === 'prod_price') {
      const price = Number(text?.replaceAll(/\s+/g, ''));
      if (!Number.isFinite(price) || price <= 0) {
        await ctx.reply('❗ Iltimos, musbat raqam kiriting (masalan: 50000).');
        return true;
      }
      session.data.price = price;
      session.step = 'prod_file';
      await ctx.reply(
        "4-qadam: To'lov tasdiqlangandan so'ng foydalanuvchiga yuboriladigan faylni (hujjat/video) yoki havolani (https://...) yuboring:",
        adminCancelKeyboard()
      );
      return true;
    }

    if (session.step === 'prod_file') {
      const parsed = extractFileOrUrl(ctx, text);
      if (!parsed) {
        await ctx.reply('❗ Hujjat, video yoki to‘g‘ri URL (https://...) yuboring.');
        return true;
      }
      const created = await addProduct({ ...session.data, ...parsed });
      adminSessions.delete(adminId);
      await ctx.reply(
        `✅ <b>Yangi pullik kurs qo'shildi!</b>\n\n💎 ${escapeHtml(created.title)}\n💰 Narxi: <b>${escapeHtml(
          formatPrice(created.price, created.currency)
        )}</b>`,
        { parse_mode: 'HTML', ...adminMenuKeyboard() }
      );
      return true;
    }

    if (session.step === 'poll_question') {
      if (!text) return ctx.reply("❗ So'rovnoma savolini kiriting."), true;
      session.data.question = text;
      session.step = 'poll_options';
      await ctx.reply(
        '2-qadam: Variantlarni har birini <b>yangi qatordan</b> yuboring (2–10 ta):',
        { parse_mode: 'HTML', ...adminCancelKeyboard() }
      );
      return true;
    }

    if (session.step === 'poll_options') {
      const options = (text || '').split('\n').map((l) => l.trim()).filter(Boolean);
      if (options.length < 2 || options.length > 10) {
        await ctx.reply('❗ Kamida 2 ta va ko‘pi bilan 10 ta variant kiriting.');
        return true;
      }
      const updated = await setPoll({ question: session.data.question, optionTexts: options });
      adminSessions.delete(adminId);
      await ctx.reply(
        `✅ <b>Ovoz berish yangilandi!</b>\n\nSavol: <b>${escapeHtml(updated.question)}</b>`,
        { parse_mode: 'HTML', ...adminMenuKeyboard() }
      );
      return true;
    }

    return false;
  };
}

function extractFileOrUrl(ctx, text) {
  if (ctx.message?.document) {
    return { type: 'document', fileIdOrUrl: ctx.message.document.file_id };
  }
  if (ctx.message?.video) {
    return { type: 'video', fileIdOrUrl: ctx.message.video.file_id };
  }
  if (text && /^https?:\/\/\S+$/i.test(text)) {
    return { type: 'url', fileIdOrUrl: text };
  }
  return null;
}
