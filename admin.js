/* ==========================================================================
   admin.js — Logika Dashboard Admin (rasa-kopi: dashboard-admin.html)
   Berisi: kelola menu & stok, ringkasan keuntungan hari ini, dan riwayat
   keuntungan per hari (otomatis terkunci begitu tanggal berganti).
========================================================================== */

let adminState = {
  products: [],
};

/* Kecilkan foto yang diunggah (resize + kompres) supaya hemat tempat di
   localStorage — foto asli dari HP kadang 2-5MB, sedangkan localStorage
   browser total hanya sekitar 5MB per situs. Hasil di sini biasanya
   di bawah 100KB per foto. */
function compressImageFile(file, maxDim, quality) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round(height * (maxDim / width));
            width = maxDim;
          } else {
            width = Math.round(width * (maxDim / height));
            height = maxDim;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        canvas.getContext("2d").drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = () => reject(new Error("Gagal memuat gambar"));
      img.src = reader.result;
    };
    reader.onerror = () => reject(new Error("Gagal membaca file"));
    reader.readAsDataURL(file);
  });
}

/* ---------------------------- ringkasan hari ini ---------------------------- */

function renderRingkasanHariIni() {
  const today = todayKey();
  const archived = loadArchive().find((a) => a.tanggal === today) || {
    total: 0,
    profit: 0,
    trx: 0,
  };
  const sales = loadSales().filter((s) => s.tanggal === today);
  const revenue = archived.total + sales.reduce((s, x) => s + x.total, 0);
  const profit = archived.profit + sales.reduce((s, x) => s + x.profit, 0);
  const trx = archived.trx + sales.length;

  document.getElementById("statPendapatan").textContent = rupiah(revenue);
  document.getElementById("statKeuntungan").textContent = rupiah(profit);
  document.getElementById("statTransaksi").textContent = trx;
  document.getElementById("statTanggalHariIni").textContent =
    formatTanggalPanjang(today);

  // Tombol reset hanya relevan kalau masih ada transaksi mentah yang belum diarsipkan
  document.getElementById("btnResetHarian").disabled = sales.length === 0;
}

/* ---------------------------- riwayat keuntungan per hari ---------------------------- */

function renderRiwayat() {
  const wrap = document.getElementById("historyList");
  const groups = groupSalesByDate(loadSales(), loadArchive());

  if (groups.length === 0) {
    wrap.innerHTML = `<p class="empty-state">Belum ada riwayat transaksi.</p>`;
    return;
  }

  const today = todayKey();
  wrap.innerHTML = groups
    .map(
      (g) => `
    <div class="history-row ${g.tanggal === today ? "is-today" : ""}">
      <span class="history-tanggal">${formatTanggalPanjang(g.tanggal)}${g.tanggal === today ? ' <span class="history-tag">Hari ini</span>' : ""}</span>
      <span class="history-detail">
        Pendapatan: <strong>${rupiah(g.total)}</strong>
        &nbsp;·&nbsp; Keuntungan: <strong>${rupiah(g.profit)}</strong>
        &nbsp;·&nbsp; Transaksi: <strong>${g.trx}</strong>
      </span>
    </div>
  `,
    )
    .join("");
}

function resetHarian() {
  const today = todayKey();
  const sales = loadSales();
  const salesHariIni = sales.filter((s) => s.tanggal === today);
  if (salesHariIni.length === 0) return;
  if (
    !confirm(
      "Reset transaksi HARI INI? Rekap pendapatan/keuntungan hari ini akan tetap tersimpan di Riwayat Keuntungan Harian, tapi daftar transaksi mentahnya akan dikosongkan. Stok tidak akan berubah.",
    )
  )
    return;

  const revenue = salesHariIni.reduce((s, x) => s + x.total, 0);
  const profit = salesHariIni.reduce((s, x) => s + x.profit, 0);

  addToArchive({
    tanggal: today,
    total: revenue,
    profit: profit,
    trx: salesHariIni.length,
  });
  replaceSales(sales.filter((s) => s.tanggal !== today));

  renderRingkasanHariIni();
  renderRiwayat();
  showToast(
    "Transaksi hari ini direset — rekapnya tetap tersimpan di Riwayat Keuntungan Harian.",
  );
}

/* ---------------------------- kelola menu & stok ---------------------------- */

function renderAdminTable() {
  const wrap = document.getElementById("adminTableBody");
  wrap.innerHTML = "";

  adminState.products.forEach((p) => {
    const row = document.createElement("div");
    row.className = "admin-row";
    row.innerHTML = `
      <div class="admin-cell admin-cell-foto">
        ${p.foto ? `<img src="${p.foto}" alt="">` : `<span>${iconFor(p.kategori)}</span>`}
      </div>
      <div class="admin-cell admin-cell-main">
        <input type="text" class="admin-input admin-nama" value="${escapeAttr(p.nama)}" data-field="nama">
        <select class="admin-input admin-kategori" data-field="kategori">
          <option value="kopi" ${p.kategori === "kopi" ? "selected" : ""}>Kopi</option>
          <option value="makanan" ${p.kategori === "makanan" ? "selected" : ""}>Makanan</option>
        </select>
        <input type="text" class="admin-input admin-desk" value="${escapeAttr(p.deskripsi || "")}" data-field="deskripsi" placeholder="Keterangan singkat">
      </div>
      <div class="admin-cell admin-cell-angka">
        <label>Harga jual<input type="number" class="admin-input" value="${p.harga}" data-field="harga" min="0"></label>
        <label>Modal<input type="number" class="admin-input" value="${p.modal || 0}" data-field="modal" min="0"></label>
      </div>
      <div class="admin-cell admin-cell-stok">
        <label>Stok<input type="number" class="admin-input" value="${p.stok}" data-field="stok" min="0"></label>
        <div class="admin-stok-btns">
          <button class="mini-btn" data-stok="-1">−1</button>
          <button class="mini-btn" data-stok="5">+5</button>
          <button class="mini-btn" data-stok="1">+1</button>
        </div>
      </div>
      <div class="admin-cell admin-cell-foto-input">
        <input type="text" class="admin-input" placeholder="URL foto (opsional)" value="${escapeAttr(p.foto || "")}" data-field="foto">
        <input type="file" accept="image/*" class="admin-file">
      </div>
      <div class="admin-cell admin-cell-aksi">
        <button class="mini-btn danger" data-del="1">Hapus</button>
      </div>
    `;

    row.querySelectorAll("[data-field]").forEach((input) => {
      input.addEventListener("change", () => {
        const field = input.dataset.field;
        let val = input.value;
        if (field === "harga" || field === "modal" || field === "stok")
          val = Number(val) || 0;
        const before = p[field];
        p[field] = val;
        const ok = saveProducts(adminState.products);
        if (!ok) {
          p[field] = before;
          showToast(
            `Perubahan pada "${p.nama}" gagal disimpan — penyimpanan browser penuh.`,
            true,
          );
          return;
        }
        renderAdminTable();
        showToast(
          `Menu "${p.nama}" diperbarui — perubahan langsung berlaku di Dashboard Pembeli.`,
        );
      });
    });

    row.querySelectorAll("[data-stok]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const delta = Number(btn.dataset.stok);
        p.stok = Math.max(0, p.stok + delta);
        saveProducts(adminState.products);
        renderAdminTable();
        showToast(`Stok "${p.nama}" sekarang ${p.stok}.`);
      });
    });

    row.querySelector(".admin-file").addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file) return;
      compressImageFile(file, 480, 0.72)
        .then((dataUrl) => {
          p.foto = dataUrl;
          const ok = saveProducts(adminState.products);
          if (!ok) {
            showToast(
              `Foto "${p.nama}" gagal disimpan — penyimpanan browser penuh. Coba foto lain, atau isi kolom "URL foto" dengan path file yang kamu taruh di folder project.`,
              true,
            );
            return;
          }
          renderAdminTable();
        })
        .catch(() => {
          showToast("Gagal memproses foto. Coba file gambar lain.", true);
        });
    });

    row.querySelector("[data-del]").addEventListener("click", () => {
      if (!confirm(`Hapus menu "${p.nama}"?`)) return;
      adminState.products = adminState.products.filter((x) => x.id !== p.id);
      saveProducts(adminState.products);
      renderAdminTable();
    });

    wrap.appendChild(row);
  });
}

function addNewProduct() {
  const nama = document.getElementById("newNama").value.trim();
  const kategori = document.getElementById("newKategori").value;
  const harga = Number(document.getElementById("newHarga").value) || 0;
  const modal = Number(document.getElementById("newModal").value) || 0;
  const stok = Number(document.getElementById("newStok").value) || 0;
  const deskripsi = document.getElementById("newDeskripsi").value.trim();
  const foto = document.getElementById("newFoto").value.trim();

  if (!nama || harga <= 0) {
    showToast("Isi minimal nama menu dan harga jual.", true);
    return;
  }

  adminState.products.push({
    id: uid(kategori === "kopi" ? "kp" : "mk"),
    kategori,
    nama,
    harga,
    modal,
    stok,
    deskripsi,
    foto,
  });
  saveProducts(adminState.products);
  renderAdminTable();

  [
    "newNama",
    "newHarga",
    "newModal",
    "newStok",
    "newDeskripsi",
    "newFoto",
  ].forEach((id) => (document.getElementById(id).value = ""));
  showToast(`Menu "${nama}" berhasil ditambahkan.`);
}

/* ---------------------------- ekspor data.js ---------------------------- */
/* Menu & foto yang diubah di Dashboard Admin hanya tersimpan di localStorage
   browser ini. Supaya device lain (HP, laptop lain, atau siapapun yang buka
   link hosting) melihat data yang sama, ekspor ke data.js lalu timpa file
   lama di project sebelum di-upload ulang ke hosting (Netlify, dsb). */
function exportDataJs() {
  const tanggal = formatTanggalPanjang(todayKey());
  const isi = JSON.stringify(adminState.products, null, 2);

  const content = `/* ==========================================================================
   data.js — Data menu "Rasa Kopi"
   Diekspor otomatis dari Dashboard Admin pada ${tanggal}.
   --------------------------------------------------------------------------
   Timpa file data.js lama di project kamu dengan file ini, lalu upload ulang
   ke hosting (Netlify/GitHub Pages/dll). Dengan begitu, device manapun yang
   pertama kali membuka link akan langsung melihat menu & foto yang sama
   seperti di Dashboard Admin ini — bukan cuma di browser ini saja.
========================================================================== */

const RK_DEFAULT_PRODUCTS = ${isi};
`;

  const blob = new Blob([content], { type: "text/javascript" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "data.js";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);

  showToast(
    "data.js terbaru terunduh. Timpa file lama di project kamu, lalu upload ulang ke hosting.",
  );
}

/* ---------------------------- init ---------------------------- */

function init() {
  adminState.products = loadProducts();

  renderRingkasanHariIni();
  renderRiwayat();
  renderAdminTable();

  document
    .getElementById("btnAddProduct")
    .addEventListener("click", addNewProduct);
  document
    .getElementById("btnResetHarian")
    .addEventListener("click", resetHarian);
  document
    .getElementById("btnExportData")
    .addEventListener("click", exportDataJs);

  // Perbarui ringkasan tiap menit, jaga-jaga kalau dibiarkan terbuka lewat tengah malam
  setInterval(renderRingkasanHariIni, 60000);

  // Kalau ada transaksi baru dari Dashboard Pembeli di tab lain, perbarui otomatis
  onExternalStorageChange(() => {
    adminState.products = loadProducts();
    renderRingkasanHariIni();
    renderRiwayat();
    renderAdminTable();
  });
}

document.addEventListener("DOMContentLoaded", init);
