import crypto from 'node:crypto';
import { MongoClient } from 'mongodb';

const NO_ID = { projection: { _id: 0 } };

let client = null;
let col = {};

const nowIso = () => new Date().toISOString();

function defaultPoll() {
  return {
    question: "Keyingi To'g'rivoyTV videosi qaysi mavzuda bo'lsin?",
    options: [
      { id: 'opt_1', text: 'Ssenariy yozish sirlari', votes: [] },
      { id: 'opt_2', text: "ElevenLabs'da professional ovoz berish", votes: [] },
      { id: 'opt_3', text: '2D animatsiya va montaj asoslari', votes: [] },
    ],
    active: true,
  };
}

function defaultProduct() {
  return {
    id: 'prod_vip',
    title: '🎬 To‘liq Animatsiya Kursi (VIP)',
    description:
      "Noldan professional 2D animatsiya yaratish, ssenariy, ElevenLabs ovoz berish va montaj bo'yicha to'liq video darslar to'plami.",
    price: 50000,
    currency: "so'm",
    type: 'url',
    fileIdOrUrl: 'https://t.me/togrivoytv',
    createdAt: nowIso(),
  };
}

// --- Ulanish ---
export async function initDb() {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) throw new Error('MONGODB_URI .env faylida ko‘rsatilmagan');

  client = new MongoClient(uri, { serverSelectionTimeoutMS: 10_000 });
  await client.connect();

  const db = client.db(process.env.MONGODB_DB_NAME?.trim() || 'togrivoytv');
  col = {
    users: db.collection('users'),
    ideas: db.collection('ideas'),
    products: db.collection('products'),
    orders: db.collection('orders'),
    settings: db.collection('settings'),
  };

  await Promise.all([
    col.users.createIndex({ id: 1 }, { unique: true }),
    col.products.createIndex({ id: 1 }, { unique: true }),
    col.orders.createIndex({ id: 1 }, { unique: true }),
    col.orders.createIndex({ userId: 1, status: 1 }),
  ]);

  // Standart mahsulot va so'rovnoma faqat birinchi ishga tushishda yaratiladi
  // (admin o'chirib tashlagan mahsulot qayta paydo bo'lmasligi uchun).
  const alreadySeeded = await col.settings.findOneAndUpdate(
    { _id: 'seeded' },
    { $setOnInsert: { at: nowIso() } },
    { upsert: true, returnDocument: 'before' }
  );
  if (!alreadySeeded) {
    await col.products.insertOne(defaultProduct());
    await col.settings.updateOne(
      { _id: 'poll' },
      { $setOnInsert: defaultPoll() },
      { upsert: true }
    );
  }

  console.log('🍃 MongoDB ga ulandi.');
}

export async function closeDb() {
  if (client) {
    await client.close();
    client = null;
  }
}

// --- Foydalanuvchilar ---
export async function upsertUser({ id, username = '', firstName = '' }) {
  return col.users.findOneAndUpdate(
    { id },
    {
      $set: { username: username || '', firstName: firstName || '', isBlocked: false },
      $setOnInsert: { id, joinedAt: nowIso() },
    },
    { upsert: true, returnDocument: 'after', ...NO_ID }
  );
}

export async function markUserBlocked(userId, isBlocked = true) {
  return col.users.findOneAndUpdate(
    { id: userId },
    { $set: { isBlocked } },
    { returnDocument: 'after', ...NO_ID }
  );
}

export async function getAllUsers() {
  return col.users.find({}, NO_ID).toArray();
}

// --- Pullik mahsulotlar ---
export async function getAllProducts() {
  return col.products.find({}, NO_ID).sort({ createdAt: 1 }).toArray();
}

export async function getProductById(id) {
  return col.products.findOne({ id }, NO_ID);
}

export async function addProduct({ title, description, price, currency = "so'm", type, fileIdOrUrl }) {
  const product = {
    id: `prod_${crypto.randomUUID().slice(0, 8)}`,
    title,
    description,
    price: Number(price),
    currency,
    type,
    fileIdOrUrl,
    createdAt: nowIso(),
  };
  await col.products.insertOne({ ...product });
  return product;
}

export async function deleteProduct(id) {
  return col.products.findOneAndDelete({ id }, NO_ID);
}

// --- Buyurtmalar va chek tasdiqlash ---
export async function createOrder({ userId, username = '', firstName = '', productId, productTitle, amount, currency = "so'm" }) {
  const order = {
    id: `ord_${crypto.randomUUID().slice(0, 8)}`,
    userId,
    username,
    firstName,
    productId,
    productTitle,
    amount: Number(amount),
    currency,
    status: 'pending', // pending -> waiting_approval -> paid | rejected
    receiptFileId: null,
    receiptType: null,
    createdAt: nowIso(),
    paidAt: null,
  };
  await col.orders.insertOne({ ...order });
  return order;
}

export async function getOrderById(orderId) {
  return col.orders.findOne({ id: orderId }, NO_ID);
}

export async function attachOrderReceipt(orderId, { receiptFileId, receiptType }) {
  return col.orders.findOneAndUpdate(
    { id: orderId, status: { $ne: 'paid' } },
    { $set: { status: 'waiting_approval', receiptFileId, receiptType } },
    { returnDocument: 'after', ...NO_ID }
  );
}

/**
 * Buyurtma holatini o'zgartiradi. Allaqachon 'paid' bo'lgan buyurtma holati
 * o'zgarmaydi (null qaytadi) — bu admin tugmani ikki marta bosganda
 * materialning ikki marta yuborilishini oldini oladi.
 */
export async function updateOrderStatus(orderId, status) {
  const set = { status };
  if (status === 'paid') set.paidAt = nowIso();
  return col.orders.findOneAndUpdate(
    { id: orderId, status: { $ne: 'paid' } },
    { $set: set },
    { returnDocument: 'after', ...NO_ID }
  );
}

export async function getUserPaidOrders(userId) {
  return col.orders.find({ userId, status: 'paid' }, NO_ID).toArray();
}

// --- G'oyalar ---
export async function addIdea({ userId, username = '', text }) {
  const idea = {
    id: crypto.randomUUID().slice(0, 8),
    userId,
    username: username || '',
    text,
    createdAt: nowIso(),
  };
  await col.ideas.insertOne({ ...idea });
  return idea;
}

// --- Ovoz berish ---
export async function getPoll() {
  const poll = await col.settings.findOne({ _id: 'poll' }, { projection: { _id: 0 } });
  return poll || { question: '', options: [], active: false };
}

export async function voteInPoll(userId, optionId) {
  const poll = await getPoll();
  if (!poll.active || !poll.options.some((opt) => opt.id === optionId)) return null;

  // Avval barcha variantlardan eski ovozni olib tashlaymiz, so'ng yangisini qo'shamiz
  await col.settings.updateOne({ _id: 'poll' }, { $pull: { 'options.$[].votes': userId } });
  await col.settings.updateOne(
    { _id: 'poll' },
    { $addToSet: { 'options.$[opt].votes': userId } },
    { arrayFilters: [{ 'opt.id': optionId }] }
  );
  return getPoll();
}

export async function setPoll({ question, optionTexts, active = true }) {
  const poll = {
    question,
    options: optionTexts.map((text, idx) => ({ id: `opt_${idx + 1}`, text, votes: [] })),
    active,
  };
  await col.settings.replaceOne({ _id: 'poll' }, { _id: 'poll', ...poll }, { upsert: true });
  return poll;
}

// --- Statistika ---
export async function getStats() {
  const [totalUsers, blockedUsers, totalIdeas, totalProducts, pendingApprovals, paidAgg, poll] =
    await Promise.all([
      col.users.countDocuments(),
      col.users.countDocuments({ isBlocked: true }),
      col.ideas.countDocuments(),
      col.products.countDocuments(),
      col.orders.countDocuments({ status: 'waiting_approval' }),
      col.orders
        .aggregate([
          { $match: { status: 'paid' } },
          { $group: { _id: null, count: { $sum: 1 }, revenue: { $sum: '$amount' } } },
        ])
        .toArray(),
      getPoll(),
    ]);

  return {
    totalUsers,
    activeUsers: totalUsers - blockedUsers,
    blockedUsers,
    totalIdeas,
    totalProducts,
    paidOrdersCount: paidAgg[0]?.count ?? 0,
    pendingApprovals,
    totalRevenue: paidAgg[0]?.revenue ?? 0,
    poll,
  };
}
