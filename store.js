/* ==========================================================================
   store.js — Fungsi bersama (dipakai oleh dashboard-pembeli.html & dashboard-admin.html)
   Semua data disimpan di localStorage sehingga kedua dashboard saling nyambung:
   begitu admin menambah stok, pembeli langsung melihat stok terbaru (setelah
   halaman dibuka/direfresh atau tab lain memicu pembaruan).
========================================================================== */

const RK_STORAGE = {
  products: "rk_products",
  sales: "rk_sales",
  archive: "rk_archive",
};

/* ---------------------------- util umum ---------------------------- */

function rupiah(n) {
  return "Rp" + Number(n || 0).toLocaleString("id-ID");
}

function todayKey(date) {
  const d = date || new Date();
  return (
    d.getFullYear() +
    "-" +
    String(d.getMonth() + 1).padStart(2, "0") +
    "-" +
    String(d.getDate()).padStart(2, "0")
  );
}

function formatTanggalPanjang(dateKey) {
  const [y, m, d] = dateKey.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

function uid(prefix) {
  return (
    prefix +
    "-" +
    Date.now().toString(36) +
    Math.random().toString(36).slice(2, 6)
  );
}

function iconFor(kategori) {
  return kategori === "kopi" ? "☕" : "🍽️";
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

function escapeAttr(str) {
  return String(str).replace(/"/g, "&quot;");
}

/* ---------------------------- penyimpanan produk ---------------------------- */

function loadProducts() {
  const raw = localStorage.getItem(RK_STORAGE.products);
  if (raw) {
    try {
      return JSON.parse(raw);
    } catch (e) {
      /* fallthrough */
    }
  }
  localStorage.setItem(
    RK_STORAGE.products,
    JSON.stringify(RK_DEFAULT_PRODUCTS),
  );
  return JSON.parse(JSON.stringify(RK_DEFAULT_PRODUCTS));
}

function saveProducts(products) {
  try {
    localStorage.setItem(RK_STORAGE.products, JSON.stringify(products));
    return true;
  } catch (e) {
    return false;
  }
}

/* ---------------------------- penyimpanan transaksi ---------------------------- */

function loadSales() {
  const raw = localStorage.getItem(RK_STORAGE.sales);
  if (raw) {
    try {
      return JSON.parse(raw);
    } catch (e) {
      return [];
    }
  }
  return [];
}

function saveSale(sale) {
  const sales = loadSales();
  sales.push(sale);
  localStorage.setItem(RK_STORAGE.sales, JSON.stringify(sales));
}

function replaceSales(sales) {
  localStorage.setItem(RK_STORAGE.sales, JSON.stringify(sales));
}

/* ---------------------------- arsip rekap harian ---------------------------- */
/* Dipakai supaya "Reset Transaksi Hari Ini" tidak menghilangkan rekap harinya
   dari Riwayat Keuntungan Harian — total hari itu diarsipkan dulu sebelum
   catatan transaksi mentahnya dihapus. */

function loadArchive() {
  const raw = localStorage.getItem(RK_STORAGE.archive);
  if (raw) {
    try {
      return JSON.parse(raw);
    } catch (e) {
      return [];
    }
  }
  return [];
}

function saveArchive(archive) {
  localStorage.setItem(RK_STORAGE.archive, JSON.stringify(archive));
}

/* Menambahkan (bukan menimpa) rekap ke arsip tanggal yang sama — supaya kalau
   admin reset beberapa kali dalam satu hari, totalnya tetap terakumulasi. */
function addToArchive(entry) {
  const archive = loadArchive();
  const idx = archive.findIndex((a) => a.tanggal === entry.tanggal);
  if (idx >= 0) {
    archive[idx].total += entry.total;
    archive[idx].profit += entry.profit;
    archive[idx].trx += entry.trx;
  } else {
    archive.push(entry);
  }
  saveArchive(archive);
}

/* Kelompokkan transaksi per tanggal -> dipakai untuk kartu ringkasan & riwayat harian.
   Menggabungkan transaksi mentah (rk_sales) dengan rekap yang sudah diarsipkan
   (rk_archive) lewat reset, supaya angka hari yang pernah direset tetap utuh. */
function groupSalesByDate(sales, archive) {
  const map = {};
  (archive || []).forEach((a) => {
    map[a.tanggal] = {
      tanggal: a.tanggal,
      total: a.total,
      profit: a.profit,
      trx: a.trx,
    };
  });
  sales.forEach((s) => {
    if (!map[s.tanggal])
      map[s.tanggal] = { tanggal: s.tanggal, total: 0, profit: 0, trx: 0 };
    map[s.tanggal].total += s.total;
    map[s.tanggal].profit += s.profit;
    map[s.tanggal].trx += 1;
  });
  return Object.values(map).sort((a, b) => (a.tanggal < b.tanggal ? 1 : -1)); // terbaru dulu
}

/* ---------------------------- toast notifikasi ---------------------------- */

let rkToastTimer = null;
function showToast(msg, isError) {
  const toast = document.getElementById("toast");
  if (!toast) return;
  toast.textContent = msg;
  toast.className = "toast show" + (isError ? " error" : "");
  clearTimeout(rkToastTimer);
  rkToastTimer = setTimeout(() => toast.classList.remove("show"), 3200);
}

/* Sinkronisasi lintas-tab: jika localStorage berubah dari tab/halaman lain
   (misalnya admin menambah stok di tab lain), panggil callback agar
   tampilan diperbarui otomatis tanpa perlu refresh manual. */
function onExternalStorageChange(callback) {
  window.addEventListener("storage", (e) => {
    if (
      e.key === RK_STORAGE.products ||
      e.key === RK_STORAGE.sales ||
      e.key === RK_STORAGE.archive
    )
      callback();
  });
}
