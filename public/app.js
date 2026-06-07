// ─── Utilities ─────────────────────────────────────────────────────────────

function esc(str) {
  const d = document.createElement('div');
  d.textContent = String(str);
  return d.innerHTML;
}

function showMsg(text, type) {
  const el = document.getElementById('formMessage');
  el.textContent = text;
  el.className = `message message--${type}`;
  el.hidden = false;
  el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  if (type === 'success') {
    setTimeout(() => { el.hidden = true; }, 7000);
  }
}

// ─── Load products into <select> ────────────────────────────────────────────
async function loadProducts() {
  try {
    const res = await fetch('/products');
    const { products } = await res.json();
    const sel = document.getElementById('producto');
    sel.innerHTML = products
      .map(p => `<option value="${esc(p.key)}">${esc(p.name)}</option>`)
      .join('');
  } catch {
    document.getElementById('producto').innerHTML =
      '<option value="antipasto">Antipasto</option>';
  }
}

// ─── Load and render today's orders ─────────────────────────────────────────
async function loadOrders() {
  const list = document.getElementById('ordersList');
  list.innerHTML = '<p class="placeholder">Cargando pedidos…</p>';

  try {
    const res = await fetch('/orders');
    const { orders } = await res.json();

    if (!orders || !orders.length) {
      list.innerHTML = '<p class="placeholder">No hay pedidos por ahora. ¡Se el primero!</p>';
      return;
    }

    list.innerHTML = [...orders].reverse().map(o => {
      const t = new Date(o.creadoEn).toLocaleTimeString('es', {
        hour: '2-digit', minute: '2-digit',
      });
      return `
        <div class="order-card">
          <div>
            <div class="order-name">${esc(o.nombre)}</div>
            <div class="order-meta">
              ${esc(o.producto)} &middot; ${esc(o.sitio)} &middot; Entrega ${esc(o.hora)}
              &middot; Pedido a las ${t}
            </div>
          </div>
          <span class="order-badge">${esc(o.estado)}</span>
        </div>`;
    }).join('');
  } catch {
    list.innerHTML = '<p class="placeholder">No se pudieron cargar los pedidos.</p>';
  }
}

// ─── Form submit ────────────────────────────────────────────────────────────
document.getElementById('orderForm').addEventListener('submit', async (e) => {
  e.preventDefault();

  const nombreEl = document.getElementById('nombre');
  const errEl    = document.getElementById('nombreError');
  const nombre   = nombreEl.value.trim();
  const producto = document.getElementById('producto').value;

  if (!nombre) {
    errEl.textContent = 'Por favor ingresa tu nombre.';
    nombreEl.focus();
    return;
  }
  errEl.textContent = '';

  const btn = document.getElementById('submitBtn');
  btn.disabled    = true;
  btn.textContent = 'Enviando…';

  try {
    const res = await fetch('/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nombre, producto }),
    });
    const data = await res.json();

    if (data.success) {
      showMsg(data.message, 'success');
      nombreEl.value = '';
      loadOrders();
    } else {
      showMsg(data.message, 'error');
    }
  } catch {
    showMsg('Error de conexion. Por favor intenta de nuevo.', 'error');
  } finally {
    btn.disabled    = false;
    btn.textContent = 'Confirmar reserva';
  }
});

document.getElementById('refreshBtn').addEventListener('click', loadOrders);

// ─── Init ───────────────────────────────────────────────────────────────────
loadProducts();
loadOrders();
