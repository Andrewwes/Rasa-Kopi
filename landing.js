/* ==========================================================================
   landing.js — Logika Halaman Awal (rasa-kopi: index.html)
   Berisi: tombol "GO ORDER!" -> dashboard pembeli, tampilan menu read-only
   (tanpa keranjang/transaksi), dan form contact (khusus demo, tanpa backend).
========================================================================== */

let landingState = {
  products: [],
  activeCategory: "kopi",
};

/* ---------------------------- menu (read-only) ---------------------------- */

function renderLandingMenu() {
  const grid = document.getElementById("landingMenuGrid");
  const list = landingState.products.filter(
    (p) => p.kategori === landingState.activeCategory,
  );

  if (list.length === 0) {
    grid.innerHTML = `<p class="empty-state">Belum ada menu di kategori ini.</p>`;
    return;
  }

  grid.innerHTML = list
    .map(
      (p) => `
    <article class="menu-card readonly ${p.stok <= 0 ? "is-out" : ""}">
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
        </div>
      </div>
    </article>
  `,
    )
    .join("");
}

function setupLandingTabs() {
  document.querySelectorAll(".landing-menu-tabs .tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document
        .querySelectorAll(".landing-menu-tabs .tab-btn")
        .forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      landingState.activeCategory = btn.dataset.category;
      renderLandingMenu();
    });
  });
}

/* ---------------------------- go order ---------------------------- */

function setupGoOrder() {
  document.getElementById("btnGoOrder").addEventListener("click", () => {
    window.location.href = "dashboard-pembeli.html";
  });
}

/* ---------------------------- contact form (demo) ---------------------------- */

function setupContactForm() {
  const form = document.getElementById("contactForm");
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    showToast("Pesan terkirim! Terima kasih sudah menghubungi Rasa Kopi.");
    form.reset();
  });
}

/* ---------------------------- init ---------------------------- */

function init() {
  document.getElementById("tahunSekarang").textContent =
    new Date().getFullYear();

  landingState.products = loadProducts();

  setupLandingTabs();
  renderLandingMenu();
  setupGoOrder();
  setupContactForm();

  // Kalau stok/menu diubah dari Dashboard Admin di tab lain, perbarui otomatis
  onExternalStorageChange(() => {
    landingState.products = loadProducts();
    renderLandingMenu();
  });
}

document.addEventListener("DOMContentLoaded", init);
