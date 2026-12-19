"use strict";
const cfg = window.MISKUN_CONFIG || { API_BASE: "", PROJECT: "" };
const API_BASE = (cfg.API_BASE || "").replace(/\/+$/, "");
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = n => `${Number(n || 0).toLocaleString()} ${cfg.CURRENCY || "ETB"}`;
const cartKey = "miskun_cart_" + (cfg.PROJECT || "site");
const OBJECT_ID_RE = /^[0-9a-fA-F]{24}$/;

let cart = [];
try {
  cart = JSON.parse(localStorage.getItem(cartKey) || "[]");
  if (!Array.isArray(cart)) cart = [];
} catch {
  cart = [];
}

function isRealMongoId(val) {
  return typeof val === "string" && OBJECT_ID_RE.test(val.trim());
}

function saveCart() {
  localStorage.setItem(cartKey, JSON.stringify(cart));
  renderCartCount();
  renderCart();
}

function renderCartCount() {
  const el = $("#cart-count");
  if (el) el.textContent = cart.reduce((n, x) => n + (Number(x.qty) || 0), 0);
}

function toast(t) {
  const e = $("#toast");
  if (e) {
    e.textContent = t;
    e.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => e.classList.remove("show"), 2600);
  }
}

async function api(path, opts = {}) {
  if (!API_BASE) throw new Error("API URL is not configured");
  const mergedHeaders = { "Content-Type": "application/json", ...(opts.headers || {}) };
  const r = await fetch(API_BASE + path, {
    ...opts,
    headers: mergedHeaders
  });
  let d = {};
  try { d = await r.json(); } catch {}
  if (!r.ok || d.success === false) throw new Error(d.message || `Request failed (${r.status})`);
  return d;
}

function addItem(item) {
  const mongoId = item && item._id && isRealMongoId(String(item._id)) ? String(item._id).trim() : "";
  const rawId = String(item._id || item.id || item.name);
  const isDemo = !mongoId && (Boolean(item.isDemo) || (Array.isArray(cfg.DEMO_PRODUCTS) && cfg.DEMO_PRODUCTS.some(d => String(d.id) === rawId || d.name === item.name)));
  const id = mongoId || rawId;
  const existing = cart.find(i => i.id === id);
  if (existing) existing.qty = Number(existing.qty || 1) + 1;
  else cart.push({ id, productId: mongoId || null, isDemo, name: item.name, price: Number(item.price) || 0, qty: 1 });
  saveCart();
  toast("Added to your bag");
}

function updateQty(id, delta) {
  const existing = cart.find(i => i.id === id);
  if (!existing) return;
  existing.qty = Number(existing.qty || 1) + delta;
  if (existing.qty <= 0) cart = cart.filter(i => i.id !== id);
  saveCart();
}

function removeItem(id) {
  cart = cart.filter(i => i.id !== id);
  saveCart();
}

function productsFallback() {
  return (cfg.DEMO_PRODUCTS || []).map(p => ({ ...p, isDemo: true }));
}

async function loadProducts() {
  let list = productsFallback();
  if (API_BASE && cfg.PROJECT) {
    try {
      const d = await api(`/api/${cfg.PROJECT}/products`);
      if (Array.isArray(d.products) && d.products.length) {
        list = d.products.map(p => ({ ...p, isDemo: false }));
      }
    } catch (e) {
      toast("Showing preview items — API unreachable");
    }
  }
  return list;
}

function renderProducts(items) {
  const host = $("#products-grid") || $("#products");
  if (!host) return;
  if (!items.length) {
    host.innerHTML = `<p class="muted">No matching items found.</p>`;
    return;
  }
  host.innerHTML = items.map((p, i) => `
    <article class="card">
      <div class="item-art">${esc(p.emoji || "✦")}</div>
      <div class="muted">${esc(p.category || "Featured")}</div>
      <h3>${esc(p.name)}</h3>
      <p class="muted">${esc(p.description || "Made with care, ready for you.")}</p>
      <div class="price">${money(p.price)}</div>
      <button class="btn" type="button" data-add="${i}">Add to bag</button>
    </article>
  `).join("");
  host.querySelectorAll("[data-add]").forEach(b => {
    b.onclick = () => addItem(items[Number(b.dataset.add)]);
  });
}

function renderCart() {
  const el = $("#cart-items");
  if (el) {
    if (!cart.length) {
      el.innerHTML = "<p>Your bag is empty.</p>";
    } else {
      el.innerHTML = cart.map(x => `
        <div class="cart-row" style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin:8px 0;">
          <span>${esc(x.name)} × ${Number(x.qty)} <b>${money(Number(x.price) * Number(x.qty))}</b></span>
          <span style="display:flex;gap:4px;">
            <button type="button" class="btn" style="padding:4px 8px;" data-dec="${esc(x.id)}">−</button>
            <button type="button" class="btn" style="padding:4px 8px;" data-inc="${esc(x.id)}">+</button>
            <button type="button" class="btn" style="padding:4px 8px;" data-rem="${esc(x.id)}">×</button>
          </span>
        </div>
      `).join("");
      el.querySelectorAll("[data-dec]").forEach(b => b.onclick = () => updateQty(b.dataset.dec, -1));
      el.querySelectorAll("[data-inc]").forEach(b => b.onclick = () => updateQty(b.dataset.inc, 1));
      el.querySelectorAll("[data-rem]").forEach(b => b.onclick = () => removeItem(b.dataset.rem));
    }
  }
  const total = $("#cart-total");
  if (total) total.textContent = money(cart.reduce((s, x) => s + Number(x.price) * Number(x.qty), 0));
}

function makeIdempotencyKey() {
  if (window.crypto && typeof window.crypto.randomUUID === "function") {
    return "ord-" + window.crypto.randomUUID();
  }
  return "ord-" + Date.now() + "-" + Math.random().toString(36).slice(2, 12);
}

function setupCheckout() {
  const f = $("#checkout");
  if (!f) return;
  let submitting = false;
  const pendingStorageKey = "miskun_pending_order_" + (cfg.PROJECT || "site");
  let pendingKey = localStorage.getItem(pendingStorageKey) || "";
  const btn = f.querySelector("button[type=submit], button:not([type=button])");
  const defaultBtnText = btn ? btn.textContent : "Place order";

  f.onsubmit = async e => {
    e.preventDefault();
    if (submitting) return;
    if (!cart.length) return toast("Your bag is empty");

    const hasDemoOnly = cart.some(x => x.isDemo && !isRealMongoId(x.productId || x.id));
    if (hasDemoOnly) {
      return toast("Preview/demo items cannot place live orders. Please connect to the catalog.");
    }

    submitting = true;
    if (!pendingKey) {
      pendingKey = makeIdempotencyKey();
      localStorage.setItem(pendingStorageKey, pendingKey);
    }
    if (btn) {
      btn.disabled = true;
      btn.textContent = "Placing order...";
    }

    const fd = new FormData(f);
    const payload = {
      idempotencyKey: pendingKey,
      customerName: String(fd.get("name") || "").trim(),
      phone: String(fd.get("phone") || "").trim(),
      address: String(fd.get("address") || "").trim(),
      items: cart.map(x => ({
        productId: isRealMongoId(x.productId) ? x.productId : (isRealMongoId(x.id) ? x.id : null),
        isDemo: Boolean(x.isDemo),
        name: x.name,
        price: Number(x.price) || 0,
        quantity: Number(x.qty) || 1
      }))
    };
    try {
      const d = await api(`/api/${cfg.PROJECT}/orders`, {
        method: "POST",
        headers: { "Idempotency-Key": pendingKey },
        body: JSON.stringify(payload)
      });
      toast("Order received: " + d.orderId);
      cart = [];
      pendingKey = "";
      localStorage.removeItem(pendingStorageKey);
      saveCart();
      f.reset();
    } catch (err) {
      toast(err.message || "Could not submit order");
    } finally {
      submitting = false;
      if (btn) {
        btn.disabled = false;
        btn.textContent = defaultBtnText;
      }
    }
  };
}

function setupContact() {
  const f = $("#contact-form");
  if (!f) return;
  f.onsubmit = async e => {
    e.preventDefault();
    const fd = new FormData(f);
    try {
      await api(`/api/${cfg.PROJECT}/messages`, {
        method: "POST",
        body: JSON.stringify({
          name: String(fd.get("name") || "").trim(),
          email: String(fd.get("email") || "").trim(),
          message: String(fd.get("message") || "").trim()
        })
      });
      toast("Message sent");
      f.reset();
    } catch (err) {
      toast(err.message || "Could not send message");
    }
  };
}

document.addEventListener("DOMContentLoaded", async () => {
  renderCartCount();
  renderCart();
  setupCheckout();
  setupContact();
  const items = await loadProducts();
  renderProducts(items);
  const search = $("#search");
  if (search) {
    search.oninput = () => {
      const q = search.value.trim().toLowerCase();
      renderProducts(items.filter(x =>
        String(x.name || "").toLowerCase().includes(q) ||
        String(x.category || "").toLowerCase().includes(q) ||
        String(x.description || "").toLowerCase().includes(q)
      ));
    };
  }
});
