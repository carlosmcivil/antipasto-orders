const express = require('express');
const fs      = require('fs');
const path    = require('path');

const app  = express();
const PORT = process.env.PORT || 3000;
const ORDERS_FILE = path.join(__dirname, 'orders.json');

// ─── Products configuration ────────────────────────────────────────────────
// To add a new product: add an entry here with available: true.
// No other code needs to change.
const PRODUCTS = {
  antipasto: { name: 'Antipasto', available: true },
  // pizza:     { name: 'Pizza',     available: false },
  // empanada:  { name: 'Empanada',  available: false },
};

// ─── Service configuration ─────────────────────────────────────────────────
// NOTE: The server uses the system's local timezone.
// Override with: TZ=America/Argentina/Buenos_Aires node server.js
const SERVICE_OPEN_HOUR  = 6;   // 6:00 AM inclusive
const SERVICE_CLOSE_HOUR = 14;  // 2:00 PM exclusive (orders blocked at 14:00:00)
const FIXED_SITE          = 'concesionario';
const FIXED_DELIVERY_TIME = '12:00 PM';

// ─── Telegram notifications ────────────────────────────────────────────────
// Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID as environment variables.
// If not set, notifications are silently skipped.
async function notifyTelegram(order) {
  const token  = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return;

  const hora = new Date(order.creadoEn).toLocaleTimeString('es', {
    hour: '2-digit', minute: '2-digit', timeZone: process.env.TZ || undefined,
  });
  const text =
    `Nuevo pedido!\n` +
    `Nombre: ${order.nombre}\n` +
    `Producto: ${order.producto}\n` +
    `Entrega: ${order.hora} en ${order.sitio}\n` +
    `Pedido a las: ${hora}`;

  try {
    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text }),
    });
  } catch (err) {
    console.error('Telegram notification failed:', err.message);
  }
}

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ─── Persistence helpers ───────────────────────────────────────────────────
function loadOrders() {
  try {
    if (fs.existsSync(ORDERS_FILE)) {
      return JSON.parse(fs.readFileSync(ORDERS_FILE, 'utf8'));
    }
  } catch {
    /* If file is corrupt, start fresh */
  }
  return [];
}

function saveOrders(orders) {
  fs.writeFileSync(ORDERS_FILE, JSON.stringify(orders, null, 2), 'utf8');
}

// ─── Time helpers ──────────────────────────────────────────────────────────
function isServiceOpen() {
  const hour = new Date().getHours();
  return hour >= SERVICE_OPEN_HOUR && hour < SERVICE_CLOSE_HOUR;
}

function todayString() {
  return new Date().toDateString();
}

// ─── Routes ────────────────────────────────────────────────────────────────

// List available products
app.get('/products', (_req, res) => {
  const available = Object.entries(PRODUCTS)
    .filter(([, p]) => p.available)
    .map(([key, p]) => ({ key, name: p.name }));
  res.json({ success: true, products: available });
});

// List today's orders
app.get('/orders', (_req, res) => {
  const all = loadOrders();
  const today = all.filter(o => new Date(o.creadoEn).toDateString() === todayString());
  res.json({ success: true, orders: today });
});

// Create an order
app.post('/orders', (req, res) => {
  if (!isServiceOpen()) {
    return res.status(403).json({
      success: false,
      message:
        'El servicio de pedidos está cerrado. ' +
        'Horario de atención: de 6:00 AM a 2:00 PM. ' +
        'Solo se aceptan pedidos para las 12:00 PM.',
    });
  }

  const { nombre, producto } = req.body;

  if (!nombre || nombre.trim() === '') {
    return res.status(400).json({ success: false, message: 'El nombre es obligatorio.' });
  }

  const productKey = ((producto || '') + '').toLowerCase() || 'antipasto';
  if (!PRODUCTS[productKey] || !PRODUCTS[productKey].available) {
    return res.status(400).json({
      success: false,
      message: `Producto no disponible: "${productKey}".`,
    });
  }

  const orders = loadOrders();
  const newOrder = {
    id:        `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    nombre:    nombre.trim(),
    sitio:     FIXED_SITE,
    hora:      FIXED_DELIVERY_TIME,
    producto:  PRODUCTS[productKey].name,
    estado:    'pendiente',
    creadoEn:  new Date().toISOString(),
  };

  orders.push(newOrder);
  saveOrders(orders);
  notifyTelegram(newOrder).catch(() => {});

  res.status(201).json({
    success: true,
    message:
      `Pedido registrado. Tu ${newOrder.producto} estará en el ${newOrder.sitio} ` +
      `a las ${newOrder.hora}. Recorda traer efectivo.`,
    order: newOrder,
  });
});

// ─── Start ─────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  console.log(`\n  Servidor corriendo en http://localhost:${PORT}`);
  console.log(`  Zona horaria: ${tz}`);
  console.log(`  Horario de atencion: ${SERVICE_OPEN_HOUR}:00 - ${SERVICE_CLOSE_HOUR}:00 (2:00 PM)`);
  console.log(
    `  Productos: ${Object.entries(PRODUCTS)
      .filter(([, p]) => p.available)
      .map(([, p]) => p.name)
      .join(', ')}\n`
  );
});
