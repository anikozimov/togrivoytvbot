import 'dotenv/config';
import { Telegraf } from 'telegraf';
import {
  addIdea,
  getPoll,
  closeDb,
  initDb,
  upsertUser,
  voteInPoll,
} from './db.js';
import {
  MENU_BUTTONS,
  cancelKeyboard,
  mainMenuKeyboard,
  pollKeyboard,
  subscriptionKeyboard,
} from './keyboards.js';
import { registerAdminHandlers } from './admin.js';
import { registerPaymentHandlers } from './payments.js';
import { startHttpServer, startSelfPing } from './server.js';

const BOT_TOKEN = process.env.BOT_TOKEN?.trim();
const CHANNEL_USERNAME = process.env.CHANNEL_USERNAME?.trim();
const ADMIN_ID = Number(process.env.ADMIN_ID);
const CARD_NUMBER = process.env.CARD_NUMBER?.trim() || '';
const CARD_HOLDER = process.env.CARD_HOLDER?.trim() || 'Admin';

if (
  !BOT_TOKEN ||
  !CHANNEL_USERNAME ||
  !process.env.MONGODB_URI?.trim() ||
  !Number.isInteger(ADMIN_ID) ||
  ADMIN_ID <= 0
) {
  console.error(
    "❌ Xatolik: .env faylida BOT_TOKEN, CHANNEL_USERNAME, ADMIN_ID va MONGODB_URI to'liq ko'rsatilishi shart!"
  );
  process.exit(1);
}

const bot = new Telegraf(BOT_TOKEN);
const userStates = new Map();

function escapeHtml(text = '') {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

async function isUserSubscribed(ctx, userId) {
  try {
    const member = await ctx.telegram.getChatMember(CHANNEL_USERNAME, userId);
    if (!member) return false;
    if (member.status === 'left' || member.status === 'kicked') return false;
    if (member.status === 'restricted' && member.is_member === false) return false;
    return true;
  } catch (err) {
    console.error('Obunani tekshirishda xatolik:', err.message);
    return false;
  }
}

async function sendSubscriptionPrompt(ctx) {
  await ctx.reply(
    `👋 Assalomu alaykum!\n\nBotdan foydalanish uchun avval <b>${escapeHtml(
      CHANNEL_USERNAME
    )}</b> kanalimizga obuna bo'ling.\n\nObuna bo'lgach, "✅ Obunani tekshirish" tugmasini bosing:`,
    {
      parse_mode: 'HTML',
      ...subscriptionKeyboard(CHANNEL_USERNAME),
    }
  );
}

async function registerUser(ctx) {
  if (!ctx.from) return;
  await upsertUser({
    id: ctx.from.id,
    username: ctx.from.username || '',
    firstName: ctx.from.first_name || '',
  });
}

// To'lov (karta + chek) va Admin handlerlarini ulash
const { showShop, showMyPurchases, handleReceiptMessage } = registerPaymentHandlers(
  bot,
  userStates,
  {
    cardNumber: CARD_NUMBER,
    cardHolder: CARD_HOLDER,
    adminId: ADMIN_ID,
  }
);
const handleAdminMessage = registerAdminHandlers(bot, ADMIN_ID, userStates);

// /start
bot.start(async (ctx) => {
  userStates.delete(ctx.from.id);

  if (!(await isUserSubscribed(ctx, ctx.from.id))) {
    await sendSubscriptionPrompt(ctx);
    return;
  }

  await registerUser(ctx);

  await ctx.reply(
    `🎬 <b>To'g'rivoyTV</b> rasmiy botiga xush kelibsiz, ${escapeHtml(
      ctx.from.first_name || "do'stim"
    )}!\n\nBu yerda pullik kurslarni topishingiz, keyingi video mavzusiga ovoz berishingiz hamda o'z g'oyalaringizni yuborishingiz mumkin.`,
    { parse_mode: 'HTML', ...mainMenuKeyboard() }
  );
});

// Obunani tekshirish callback
bot.action('check_sub', async (ctx) => {
  if (!(await isUserSubscribed(ctx, ctx.from.id))) {
    await ctx.answerCbQuery("❗ Siz hali kanalga obuna bo'lmadingiz. Avval obuna bo'ling!", {
      show_alert: true,
    });
    return;
  }

  await ctx.answerCbQuery('✅ Obuna tasdiqlandi!');
  await registerUser(ctx);

  try {
    await ctx.deleteMessage();
  } catch {
    // Xabar o'chirilmasa ham davom etamiz
  }

  await ctx.reply("✅ Obuna tasdiqlandi! <b>To'g'rivoyTV</b> botiga xush kelibsiz!", {
    parse_mode: 'HTML',
    ...mainMenuKeyboard(),
  });
});

// Asosiy menyu tugmalari
bot.hears(MENU_BUTTONS.SHOP, async (ctx) => {
  userStates.delete(ctx.from.id);
  await registerUser(ctx);
  await showShop(ctx, false);
});

bot.hears(MENU_BUTTONS.MY_PURCHASES, async (ctx) => {
  userStates.delete(ctx.from.id);
  await registerUser(ctx);
  await showMyPurchases(ctx);
});

bot.hears(MENU_BUTTONS.POLL, async (ctx) => {
  userStates.delete(ctx.from.id);
  await registerUser(ctx);
  const poll = await getPoll();

  if (!poll || !poll.active || poll.options.length === 0) {
    await ctx.reply('📭 Hozircha faol ovoz berish mavjud emas.');
    return;
  }

  await ctx.reply(`📊 <b>${escapeHtml(poll.question)}</b>\n\nO'zingizga yoqqan mavzuga ovoz bering:`, {
    parse_mode: 'HTML',
    ...pollKeyboard(poll),
  });
});

bot.hears(MENU_BUTTONS.IDEA, async (ctx) => {
  await registerUser(ctx);
  userStates.set(ctx.from.id, 'awaiting_idea');
  await ctx.reply(
    "💡 <b>G'oya yuborish</b>\n\nMultfilm yoki video uchun g'oyangizni batafsil yozib yuboring. Eng yaxshi g'oyalar keyingi videolarda albatta inobatga olinadi!\n\n<i>Bekor qilish uchun quyidagi tugmani bosing.</i>",
    { parse_mode: 'HTML', ...cancelKeyboard() }
  );
});

bot.hears(MENU_BUTTONS.ABOUT, async (ctx) => {
  userStates.delete(ctx.from.id);
  const cleanChannel = CHANNEL_USERNAME.replace(/^@/, '');
  await ctx.reply(
    `ℹ️ <b>To'g'rivoyTV haqida</b>\n\n` +
      `<b>To'g'rivoyTV</b> — o'zbek tilidagi qiziqarli animatsiyalar, multfilmlar va animatsiya yaratish bo'yicha qo'llanmalar kanali.\n\n` +
      `📢 Kanalimiz: <a href="https://t.me/${cleanChannel}">${escapeHtml(CHANNEL_USERNAME)}</a>`,
    { parse_mode: 'HTML', link_preview_options: { is_disabled: true } }
  );
});

// Ovoz berish
bot.action(/^vote:(.+)$/, async (ctx) => {
  const updatedPoll = await voteInPoll(ctx.from.id, ctx.match[1]);
  if (!updatedPoll) {
    return ctx.answerCbQuery('Ovoz berish faol emas yoki variant topilmadi.', { show_alert: true });
  }

  await ctx.answerCbQuery('✅ Ovozingiz qabul qilindi!');
  try {
    await ctx.editMessageReplyMarkup(pollKeyboard(updatedPoll).reply_markup);
  } catch (err) {
    if (!err.message?.includes('message is not modified')) {
      console.error('Ovoz berish tugmalarini yangilashda xatolik:', err.message);
    }
  }
});

// Kiruvchi xabarlar (admin, to'lov cheki va g'oya yuborish)
bot.on('message', async (ctx) => {
  if (await handleAdminMessage(ctx)) return;
  if (await handleReceiptMessage(ctx)) return;

  if (userStates.get(ctx.from.id) === 'awaiting_idea') {
    const text = ctx.message?.text?.trim();
    if (text === MENU_BUTTONS.CANCEL) {
      userStates.delete(ctx.from.id);
      await ctx.reply("❌ G'oya yuborish bekor qilindi.", mainMenuKeyboard());
      return;
    }

    if (!text) {
      await ctx.reply("❗ Iltimos, g'oyangizni matn shaklida yozib yuboring.");
      return;
    }

    userStates.delete(ctx.from.id);
    await addIdea({ userId: ctx.from.id, username: ctx.from.username || '', text });

    await ctx.reply(
      "🙏 Rahmat! G'oyangiz muvaffaqiyatli qabul qilindi va To'g'rivoyTV jamoasiga yuborildi.",
      mainMenuKeyboard()
    );

    const userTag = ctx.from.username ? `@${ctx.from.username}` : "username yo'q";
    try {
      await ctx.telegram.sendMessage(
        ADMIN_ID,
        `💡 <b>Yangi g'oya keldi!</b>\n\n👤 ${escapeHtml(ctx.from.first_name || '')} (${escapeHtml(
          userTag
        )})\n🆔 <code>${ctx.from.id}</code>\n\n📝 ${escapeHtml(text)}`,
        { parse_mode: 'HTML' }
      );
    } catch (err) {
      console.error("Admin'ga g'oyani yuborishda xatolik:", err.message);
    }
  }
});

bot.catch((err, ctx) => console.error(`Bot xatoligi (${ctx.updateType}):`, err));
process.on('unhandledRejection', (reason) => console.error('Unhandled Rejection:', reason));
process.on('uncaughtException', (err) => console.error('Uncaught Exception:', err));

let httpServer = null;

async function startBot() {
  // Render portni tez aniqlashi uchun HTTP server birinchi ishga tushadi
  httpServer = await startHttpServer();
  startSelfPing();
  await initDb();
  // Telegraf v4 da launch() bot to'xtaguncha tugamaydi, shuning uchun xabar onLaunch ichida chiqariladi
  await bot.launch(() => {
    console.log("🚀 To'g'rivoyTV boti (Karta + Chek tizimi bilan) ishga tushdi!");
  });
}

async function shutdown(signal) {
  console.log(`${signal} qabul qilindi, bot to'xtatilmoqda...`);
  try {
    bot.stop(signal);
  } catch {
    // Bot hali ishga tushmagan bo'lishi mumkin
  }
  httpServer?.close();
  await closeDb().catch(() => {});
  process.exit(0);
}

startBot().catch((err) => {
  console.error('Botni ishga tushirishda xatolik:', err);
  process.exit(1);
});

process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));
