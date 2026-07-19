/* ==========================================================================
   buyer.js — Logika Dashboard Pembeli (rasa-kopi: dashboard-pembeli.html)
   Pembeli HANYA bisa: lihat menu & stok, isi keranjang, dan bayar via QRIS.
   Tidak ada akses untuk mengubah stok atau melihat keuntungan di sini.
========================================================================== */

let buyerState = {
  products: [],
  cart: {}, // { productId: qty }
  activeCategory: "kopi",
};

/* ---------------------------- render menu ---------------------------- */

function renderMenu() {
  const grid = document.getElementById("menuGrid");
  grid.innerHTML = "";

  const list = buyerState.products.filter(
    (p) => p.kategori === buyerState.activeCategory,
  );

  if (list.length === 0) {
    grid.innerHTML = `<p class="empty-state">Belum ada menu di kategori ini.</p>`;
    return;
  }

  list.forEach((p) => {
    const card = document.createElement("article");
    card.className = "menu-card" + (p.stok <= 0 ? " is-out" : "");
    card.dataset.id = p.id;

    const qtyInCart = buyerState.cart[p.id] || 0;

    card.innerHTML = `
      <div class="menu-photo">
        ${
          p.foto
            ? `<img src="${p.foto}" alt="${escapeHtml(p.nama)}">`
            : `<span class="menu-photo-fallback">${iconFor(p.kategori)}</span>`
        }
        <span class="stok-badge ${p.stok <= 0 ? "stok-habis" : p.stok <= 3 ? "stok-sedikit" : "stok-aman"}">
          ${p.stok <= 0 ? "Stok habis" : "Stok: " + p.stok}
        </span>
      </div>
      <div class="menu-body">
        <h3 class="menu-nama">${escapeHtml(p.nama)}</h3>
        <p class="menu-desk">${escapeHtml(p.deskripsi || "")}</p>
        <div class="menu-footer">
          <span class="menu-harga">${rupiah(p.harga)}</span>
          <div class="menu-qty-control">
            <button class="qty-btn" data-action="dec" ${qtyInCart <= 0 ? "disabled" : ""} aria-label="Kurangi">−</button>
            <span class="qty-value">${qtyInCart}</span>
            <button class="qty-btn" data-action="inc" ${p.stok <= qtyInCart ? "disabled" : ""} aria-label="Tambah">+</button>
          </div>
        </div>
      </div>
    `;

    card
      .querySelector('[data-action="inc"]')
      .addEventListener("click", () => addToCart(p.id));
    card
      .querySelector('[data-action="dec"]')
      .addEventListener("click", () => removeFromCart(p.id));

    grid.appendChild(card);
  });
}

/* ---------------------------- kategori tab ---------------------------- */

function setupTabs() {
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document
        .querySelectorAll(".tab-btn")
        .forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      buyerState.activeCategory = btn.dataset.category;
      renderMenu();
    });
  });
}

/* ---------------------------- keranjang / struk ---------------------------- */

function addToCart(id) {
  const p = buyerState.products.find((x) => x.id === id);
  if (!p) return;
  const current = buyerState.cart[id] || 0;
  if (current >= p.stok) return;
  buyerState.cart[id] = current + 1;
  renderMenu();
  renderReceipt();
}

function removeFromCart(id) {
  if (!buyerState.cart[id]) return;
  buyerState.cart[id] -= 1;
  if (buyerState.cart[id] <= 0) delete buyerState.cart[id];
  renderMenu();
  renderReceipt();
}

function cartItems() {
  return Object.entries(buyerState.cart)
    .map(([id, qty]) => {
      const p = buyerState.products.find((x) => x.id === id);
      return { product: p, qty };
    })
    .filter((it) => it.product);
}

function cartTotal() {
  return cartItems().reduce((sum, it) => sum + it.product.harga * it.qty, 0);
}

function renderReceipt() {
  const list = document.getElementById("receiptItems");
  const items = cartItems();

  if (items.length === 0) {
    list.innerHTML = `<p class="receipt-empty">Keranjang masih kosong.<br>Pilih menu di sebelah kiri untuk mulai transaksi.</p>`;
  } else {
    list.innerHTML = items
      .map(
        (it) => `
      <div class="receipt-line">
        <span class="rl-nama">${escapeHtml(it.product.nama)} <span class="rl-qty">×${it.qty}</span></span>
        <span class="rl-harga">${rupiah(it.product.harga * it.qty)}</span>
      </div>
    `,
      )
      .join("");
  }

  document.getElementById("receiptTotal").textContent = rupiah(cartTotal());
  document.getElementById("btnCheckout").disabled = items.length === 0;
}

/* ---------------------------- checkout + QRIS ---------------------------- */

function openCheckout() {
  const items = cartItems();
  if (items.length === 0) return;
  document.getElementById("qrisTotal").textContent = rupiah(cartTotal());
  document.getElementById("qrisModal").classList.add("open");
}

function closeCheckout() {
  document.getElementById("qrisModal").classList.remove("open");
}

function confirmPayment() {
  const items = cartItems();
  if (items.length === 0) return;

  // Kurangi stok (tersimpan & langsung memengaruhi data yang dibaca dashboard admin)
  items.forEach((it) => {
    const p = buyerState.products.find((x) => x.id === it.product.id);
    if (p) p.stok = Math.max(0, p.stok - it.qty);
  });
  saveProducts(buyerState.products);

  // Catat penjualan hari ini (dipakai dashboard admin untuk hitung keuntungan)
  const revenue = items.reduce((s, it) => s + it.product.harga * it.qty, 0);
  const profit = items.reduce(
    (s, it) => s + (it.product.harga - (it.product.modal || 0)) * it.qty,
    0,
  );

  saveSale({
    tanggal: todayKey(),
    waktu: new Date().toISOString(),
    items: items.map((it) => ({
      id: it.product.id,
      nama: it.product.nama,
      qty: it.qty,
      harga: it.product.harga,
      modal: it.product.modal || 0,
    })),
    total: revenue,
    profit: profit,
  });

  buyerState.cart = {};
  closeCheckout();
  renderMenu();
  renderReceipt();

  showToast(
    "Pembayaran berhasil dikonfirmasi. Terima kasih sudah memesan di Rasa Kopi!",
  );
}

/* ---------------------------- init ---------------------------- */

function init() {
  buyerState.products = loadProducts();

  setupTabs();
  renderMenu();
  renderReceipt();

  document
    .getElementById("btnCheckout")
    .addEventListener("click", openCheckout);
  document
    .getElementById("btnCloseQris")
    .addEventListener("click", closeCheckout);
  document
    .getElementById("btnConfirmPayment")
    .addEventListener("click", confirmPayment);
  document.getElementById("qrisModal").addEventListener("click", (e) => {
    if (e.target.id === "qrisModal") closeCheckout();
  });
  document.addEventListener("keydown", (e) => {
    if (
      e.key === "Escape" &&
      document.getElementById("qrisModal").classList.contains("open")
    )
      closeCheckout();
  });

  // Kalau stok diubah dari Dashboard Admin di tab lain, perbarui tampilan otomatis
  onExternalStorageChange(() => {
    buyerState.products = loadProducts();
    renderMenu();
    renderReceipt();
  });
}

document.addEventListener("DOMContentLoaded", init);
