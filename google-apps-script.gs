/**
 * GOOGLE APPS SCRIPT — REKAP PEMESANAN JERSEY AFC
 *
 * Cara pasang:
 * 1. Buat Google Spreadsheet baru di Google Drive Anda (misal: "Rekap Jersey AFC").
 * 2. Klik menu: Ekstensi (Extensions) -> Apps Script.
 * 3. Hapus seluruh isi editor, lalu tempel (paste) seluruh kode ini.
 * 4. Klik ikon Simpan (Ctrl + S).
 * 5. Klik tombol "Terapkan" (Deploy) -> "Deployment baru" (New deployment).
 * 6. Pilih jenis: "Aplikasi web" (Web app).
 *    - Jalankan sebagai (Execute as): Saya (Me)
 *    - Yang memiliki akses (Who has access): Siapa saja (Anyone)
 * 7. Klik "Terapkan" (Deploy), lalu izinkan akses Google Sheets & Google Drive.
 * 8. Salin "URL Aplikasi Web" (https://script.google.com/macros/s/.../exec)
 *    dan masukkan ke CONFIG.appsScriptUrl di app.js.
 */

const SHEET_ORDERS = "Rekap Pesanan";
const SHEET_ITEMS = "Daftar Cetak Jersey";
const SHEET_REVISIONS = "Riwayat Revisi";
const DRIVE_FOLDER_NAME = "Bukti Transfer Jersey AFC";
// Samakan dengan CONFIG.closingDateIso di app.js. Server memberi kelonggaran
// 15 menit untuk upload yang masih berjalan saat PO ditutup.
const CLOSING_DATE_ISO = "2026-12-31T23:59:59+07:00";
const CLOSING_GRACE_MS = 15 * 60 * 1000;

// Aturan pemeriksaan di server. Harga, kode unik, dan daftar size
// harus sama dengan app.js.
const UNIT_PRICE = 60000;
const LONG_SLEEVE_FEE = 10000;
const SIZE_FEES = { "4XL": 20000 };
const SLEEVES = ["Lengan Pendek", "Lengan Panjang"];
const UNIQUE_CODE = 66;
// Form versi lama memakai kode acak 100-499. Tetap diterima supaya pembeli yang
// halamannya sudah terbuka atau sudah transfer tidak ditolak.
const OLD_UNIQUE_CODE_MIN = 100;
const OLD_UNIQUE_CODE_MAX = 499;
const MAX_JERSEYS = 50;
const MAX_PROOF_BYTES = 5 * 1024 * 1024;
const SIZE_SETS = {
  Dewasa: ["XS", "S", "M", "L", "XL", "XXL", "3XL", "4XL"],
  "Anak / Kids": ["Kids S", "Kids M", "Kids L", "Kids XL"],
};

const ORDER_HEADERS = [
  "Waktu Input",
  "Kode Order",
  "Nama Pemesan",
  "Kategori Pemesan",
  "No WhatsApp",
  "Kelas / Kelompok",
  "Jumlah Jersey",
  "Rincian Jersey",
  "Subtotal (Rp)",
  "Kode Unik (Rp)",
  "Total Transfer (Rp)",
  "Catatan",
  "Link Bukti Transfer",
];
const ITEM_HEADERS = [
  "Waktu Input",
  "Kode Order",
  "Nama Pemesan",
  "No WhatsApp",
  "Kategori Ukuran",
  "Model Lengan",
  "Size",
  "Nama Punggung",
  "No Punggung",
];
// Kolom ini ditambahkan di kanan tab pesanan saat ada revisi pertama.
const COL_REV_COUNT = "Revisi Ke";
const COL_REV_TIME = "Waktu Revisi";
const COL_PAID = "Sudah Ditransfer (Rp)";
const COL_OVERPAID = "Lebih Bayar (Rp)";
const COL_REV_PROOF = "Bukti Transfer Tambahan";
const REVISION_COLUMNS = [COL_REV_COUNT, COL_REV_TIME, COL_PAID, COL_OVERPAID, COL_REV_PROOF];

const MSG_ASK_COMMITTEE = "Data pesanan ini tidak bisa diubah otomatis. Hubungi panitia lewat WhatsApp.";

function doPost(e) {
  const lock = LockService.getScriptLock();

  try {
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : "{}";
    const data = JSON.parse(raw);

    if (data && data.action === "lookup") return jsonResponse_(lookupOrder_(data));
    if (data && data.action === "revise") return jsonResponse_(reviseOrder_(data, lock));

    const invalid = validateOrder_(data);
    if (invalid) {
      return jsonResponse_({ ok: false, error: invalid });
    }
    const proof = decodeProof_(data.proofBase64);
    if (!proof) {
      return jsonResponse_({
        ok: false,
        error: "Bukti transfer harus JPG, PNG, WEBP, atau PDF, maksimal 5 MB.",
      });
    }

    lock.waitLock(20000);

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const orderSheet = getOrCreateSheet_(ss, SHEET_ORDERS, ORDER_HEADERS);

    const itemsSheet = getOrCreateSheet_(ss, SHEET_ITEMS, ITEM_HEADERS);

    // Pesanan yang sama (kirim ulang / koneksi putus) tidak dicatat dua kali.
    if (orderExists_(orderSheet, data.orderCode)) {
      return jsonResponse_({
        ok: true,
        duplicate: true,
        orderCode: data.orderCode,
      });
    }

    if (isClosed_()) {
      return jsonResponse_({ ok: false, error: "Pemesanan sudah ditutup." });
    }

    const proofUrl = saveProofToDrive_(data.orderCode, data.buyerName, proof);

    const now = new Date();
    const jerseys = data.jerseys;
    // Nominal dihitung ulang di server, tidak memakai angka kiriman browser.
    const subtotal = subtotal_(jerseys);
    const jerseySummary = jerseySummary_(jerseys);

    // Rincian ditulis dulu, baris pesanan terakhir: kalau gagal di tengah,
    // pesanan belum dianggap tercatat sehingga masih bisa dikirim ulang.
    jerseys.forEach((j) => {
      itemsSheet.appendRow([
        now,
        text_(data.orderCode),
        text_(data.buyerName),
        text_(data.buyerWa),
      ].concat(itemCells_(j)));
    });

    orderSheet.appendRow([
      now,
      text_(data.orderCode),
      text_(data.buyerName),
      text_(limit_(data.buyerRole, 50)),
      text_(data.buyerWa),
      text_(limit_(data.buyerGroup, 100)),
      jerseys.length,
      text_(jerseySummary),
      subtotal,
      data.uniqueCode,
      subtotal + data.uniqueCode,
      text_(limit_(data.orderNotes, 500)),
      proofUrl,
    ]);
    SpreadsheetApp.flush();

    return jsonResponse_({
      ok: true,
      orderCode: data.orderCode,
    });
  } catch (err) {
    return jsonResponse_({
      ok: false,
      error: String(err && err.message ? err.message : err),
    });
  } finally {
    lock.releaseLock();
  }
}

function doGet() {
  return jsonResponse_({
    ok: true,
    message: "Endpoint Rekap Jersey AFC aktif.",
  });
}

function isClosed_() {
  return Date.now() > new Date(CLOSING_DATE_ISO).getTime() + CLOSING_GRACE_MS;
}

/** Form versi lama tidak mengirim model lengan: dianggap lengan pendek. */
function sleeve_(jersey) {
  return jersey.sleeve === undefined ? SLEEVES[0] : jersey.sleeve;
}

function subtotal_(jerseys) {
  return jerseys.reduce(
    (sum, j) =>
      sum +
      UNIT_PRICE +
      (sleeve_(j) === "Lengan Panjang" ? LONG_SLEEVE_FEE : 0) +
      (SIZE_FEES[j.size] || 0),
    0
  );
}

function jerseySummary_(jerseys) {
  return jerseys
    .map(
      (j, i) =>
        `${i + 1}. ${j.category} | ${j.size} | ${sleeve_(j)} | ${j.backName} #${j.backNumber}`
    )
    .join("\n");
}

/** Kolom "Kategori Ukuran" sampai "No Punggung" di tab daftar cetak. */
function itemCells_(j) {
  return [
    text_(j.category),
    sleeve_(j),
    text_(j.size),
    text_(j.backName),
    text_(j.backNumber),
  ];
}

function normalizeWa_(value) {
  return String(value || "")
    .replace(/\D/g, "")
    .replace(/^(62|0)+/, "");
}

/**
 * Cari pesanan untuk direvisi. Kode order dan nomor WhatsApp harus cocok
 * keduanya; pesan gagalnya sengaja sama supaya kode tidak bisa ditebak-tebak.
 */
function findOrder_(ss, data) {
  const notFound = {
    error: "Pesanan tidak ditemukan. Periksa kode order dan nomor WhatsApp yang dipakai saat memesan.",
  };
  const code = String(data.orderCode || "");
  const wa = normalizeWa_(data.buyerWa);
  if (!/^AFC-[A-Z0-9]{6}$/.test(code) || wa.length < 8) return notFound;

  const orderSheet = ss.getSheetByName(SHEET_ORDERS);
  const itemsSheet = ss.getSheetByName(SHEET_ITEMS);
  if (!orderSheet || !itemsSheet || orderSheet.getLastRow() < 2) return notFound;

  const lastColumn = orderSheet.getLastColumn();
  const rows = orderSheet.getRange(1, 1, orderSheet.getLastRow(), lastColumn).getValues();
  const headers = rows[0].map(String);
  const index = rows.findIndex((row, i) => i > 0 && String(row[1]) === code);
  if (index < 0 || normalizeWa_(rows[index][4]) !== wa) return notFound;

  // Susunan kolom diubah panitia: jangan menimpa kolom yang salah.
  const itemRows = itemsSheet.getRange(1, 1, itemsSheet.getLastRow(), ITEM_HEADERS.length).getDisplayValues();
  if (
    ORDER_HEADERS.some((h, i) => headers[i] !== h) ||
    ITEM_HEADERS.some((h, i) => itemRows[0][i] !== h)
  ) {
    return { error: MSG_ASK_COMMITTEE };
  }

  const itemRowNumbers = [];
  const jerseys = [];
  itemRows.forEach((row, i) => {
    if (i === 0 || row[1] !== code) return;
    itemRowNumbers.push(i + 1);
    jerseys.push({
      category: row[4],
      sleeve: row[5],
      size: row[6],
      backName: row[7],
      backNumber: row[8],
    });
  });

  const order = rows[index];
  const extra = (name) => {
    const i = headers.indexOf(name);
    return i < 0 ? "" : order[i];
  };
  const total = Number(order[10]);
  const paid = extra(COL_PAID) === "" ? total : Number(extra(COL_PAID));
  if (
    jerseys.length !== Number(order[6]) ||
    validateJerseys_(jerseys) ||
    !(total > 0) ||
    !(paid > 0)
  ) {
    return { error: MSG_ASK_COMMITTEE };
  }

  return {
    orderSheet: orderSheet,
    itemsSheet: itemsSheet,
    rowNumber: index + 1,
    itemRowNumbers: itemRowNumbers,
    jerseys: jerseys,
    orderCode: code,
    buyerName: String(order[2]),
    uniqueCode: Number(order[9]) || 0,
    total: total,
    paid: paid,
    revision: Number(extra(COL_REV_COUNT)) || 0,
    proofLinks: String(extra(COL_REV_PROOF) || ""),
  };
}

function lookupOrder_(data) {
  if (isClosed_()) return { ok: false, error: "Pemesanan sudah ditutup, pesanan tidak bisa direvisi lagi." };
  const order = findOrder_(SpreadsheetApp.getActiveSpreadsheet(), data);
  if (order.error) return { ok: false, error: order.error };
  return {
    ok: true,
    orderCode: order.orderCode,
    buyerName: order.buyerName,
    jerseys: order.jerseys,
    uniqueCode: order.uniqueCode,
    total: order.total,
    paid: order.paid,
    revision: order.revision,
  };
}

/** Ubah size, lengan, nama, atau nomor. Jumlah jersey tidak bisa berubah. */
function reviseOrder_(data, lock) {
  const invalid = validateJerseys_(data.jerseys);
  if (invalid) return { ok: false, error: invalid };

  lock.waitLock(20000);
  if (isClosed_()) return { ok: false, error: "Pemesanan sudah ditutup, pesanan tidak bisa direvisi lagi." };

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const order = findOrder_(ss, data);
  if (order.error) return { ok: false, error: order.error };

  const jerseys = data.jerseys;
  if (jerseys.length !== order.jerseys.length) {
    return { ok: false, error: "Jumlah jersey tidak bisa diubah lewat revisi." };
  }

  const before = jerseySummary_(order.jerseys);
  const after = jerseySummary_(jerseys);
  const result = (total, paid, revision, duplicate) => ({
    ok: true,
    duplicate: duplicate,
    orderCode: order.orderCode,
    total: total,
    paid: paid,
    overpaid: Math.max(0, paid - total),
    revision: revision,
  });
  if (before === after) {
    // Kirim ulang setelah koneksi putus: revisinya sudah tersimpan.
    if (data.baseRevision !== order.revision) {
      return result(order.total, order.paid, order.revision, true);
    }
    return { ok: false, error: "Belum ada data jersey yang diubah." };
  }
  if (data.baseRevision !== order.revision) {
    return { ok: false, error: "Pesanan ini baru saja direvisi. Buka ulang pesanannya, lalu ubah lagi." };
  }

  const subtotal = subtotal_(jerseys);
  const total = subtotal + order.uniqueCode;
  const due = total - order.paid;
  const revision = order.revision + 1;

  let proofUrl = "";
  if (due > 0) {
    // Nominal yang dilihat pembeli harus sama dengan hitungan server.
    if (data.additionalTransfer !== due) {
      return { ok: false, error: "Nominal selisih berubah. Buka ulang pesanannya, lalu coba lagi." };
    }
    const proof = decodeProof_(data.proofBase64);
    if (!proof) {
      return {
        ok: false,
        error: "Bukti transfer selisih harus JPG, PNG, WEBP, atau PDF, maksimal 5 MB.",
      };
    }
    proofUrl = saveProofToDrive_(`${order.orderCode}_REVISI${revision}`, order.buyerName, proof);
  }
  const paid = order.paid + Math.max(0, due);
  const now = new Date();

  getOrCreateSheet_(ss, SHEET_REVISIONS, [
    "Waktu Revisi",
    "Kode Order",
    "Nama Pemesan",
    "Revisi Ke",
    "Sebelum",
    "Sesudah",
    "Total Lama (Rp)",
    "Total Baru (Rp)",
    "Transfer Tambahan (Rp)",
    "Lebih Bayar (Rp)",
    "Link Bukti Tambahan",
  ]).appendRow([
    now,
    text_(order.orderCode),
    text_(order.buyerName),
    revision,
    text_(before),
    text_(after),
    order.total,
    total,
    Math.max(0, due),
    paid - total,
    proofUrl,
  ]);

  jerseys.forEach((j, i) => {
    order.itemsSheet.getRange(order.itemRowNumbers[i], 5, 1, 5).setValues([itemCells_(j)]);
  });

  const columns = revisionColumns_(order.orderSheet);
  const setExtra = (name, value) =>
    order.orderSheet.getRange(order.rowNumber, columns[name], 1, 1).setValues([[value]]);
  setExtra(COL_REV_TIME, now);
  setExtra(COL_PAID, paid);
  setExtra(COL_OVERPAID, paid - total);
  if (proofUrl) {
    setExtra(COL_REV_PROOF, order.proofLinks ? `${order.proofLinks}\n${proofUrl}` : proofUrl);
  }
  order.orderSheet.getRange(order.rowNumber, 8, 1, 2).setValues([[text_(after), subtotal]]);
  order.orderSheet.getRange(order.rowNumber, 11, 1, 1).setValues([[total]]);
  setExtra(COL_REV_COUNT, revision);
  SpreadsheetApp.flush();

  return result(total, paid, revision, false);
}

/** Nomor kolom revisi menurut judulnya; yang belum ada dibuat di paling kanan. */
function revisionColumns_(sheet) {
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0];
  const columns = {};
  REVISION_COLUMNS.forEach((name) => {
    let i = headers.indexOf(name);
    if (i < 0) {
      headers.push(name);
      i = headers.length - 1;
      const cell = sheet.getRange(1, i + 1, 1, 1);
      cell.setValues([[name]]);
      cell.setFontWeight("bold");
    }
    columns[name] = i + 1;
  });
  return columns;
}

/** Mengembalikan pesan error, atau "" kalau pesanan valid. */
function validateOrder_(data) {
  if (!data || !/^AFC-[A-Z0-9]{6}$/.test(String(data.orderCode || ""))) {
    return "Kode order tidak valid.";
  }
  const name = String(data.buyerName || "").trim();
  if (!name || name.length > 100) return "Nama pemesan tidak valid.";

  const wa = String(data.buyerWa || "");
  const waDigits = wa.replace(/\D/g, "");
  if (wa.length > 30 || waDigits.length < 9 || waDigits.length > 15) {
    return "Nomor WhatsApp tidak valid.";
  }
  if (
    data.uniqueCode !== UNIQUE_CODE &&
    !(
      Number.isInteger(data.uniqueCode) &&
      data.uniqueCode >= OLD_UNIQUE_CODE_MIN &&
      data.uniqueCode <= OLD_UNIQUE_CODE_MAX
    )
  ) {
    return "Kode unik tidak valid. Muat ulang halaman form.";
  }
  return validateJerseys_(data.jerseys);
}

function validateJerseys_(jerseys) {
  if (!Array.isArray(jerseys) || jerseys.length < 1) {
    return "Pesanan jersey kosong.";
  }
  if (jerseys.length > MAX_JERSEYS) {
    return `Maksimal ${MAX_JERSEYS} jersey per pesanan.`;
  }
  const jerseysOk = jerseys.every((j) => {
    const sizes = j && Object.keys(SIZE_SETS).includes(j.category) ? SIZE_SETS[j.category] : [];
    const backName = String((j && j.backName) || "").trim();
    return (
      sizes.includes(j && j.size) &&
      SLEEVES.includes(sleeve_(j)) &&
      backName.length >= 1 &&
      backName.length <= 16 &&
      /^\d{1,3}$/.test(String(j.backNumber || ""))
    );
  });
  return jerseysOk ? "" : "Data size, lengan, nama, atau nomor punggung tidak valid.";
}

/** Jenis file dibaca dari isinya, bukan dari nama atau tipe kiriman browser. */
function decodeProof_(base64Data) {
  if (typeof base64Data !== "string" || !base64Data) return null;
  if (base64Data.length > Math.ceil(MAX_PROOF_BYTES / 3) * 4) return null;

  let bytes;
  try {
    bytes = Utilities.base64Decode(base64Data);
  } catch (err) {
    return null;
  }
  if (bytes.length > MAX_PROOF_BYTES) return null;

  // Byte di Apps Script bertanda (-128..127), jadi dinormalkan dulu.
  const head = bytes
    .slice(0, 12)
    .map((b) => String.fromCharCode(b & 0xff))
    .join("");
  const types = [
    [head.indexOf("\xff\xd8\xff") === 0, "image/jpeg", "jpg"],
    [head.indexOf("\x89PNG\r\n\x1a\n") === 0, "image/png", "png"],
    [head.indexOf("RIFF") === 0 && head.slice(8, 12) === "WEBP", "image/webp", "webp"],
    [head.indexOf("%PDF-") === 0, "application/pdf", "pdf"],
  ];
  const match = types.find((t) => t[0]);
  return match ? { bytes: bytes, mimeType: match[1], extension: match[2] } : null;
}

function limit_(value, maxLength) {
  return String(value === undefined || value === null ? "" : value).slice(0, maxLength);
}

/**
 * Paksa nilai disimpan sebagai teks: angka 0 di depan ("07", "0812...") tetap
 * utuh dan isian berawalan "=" tidak dijalankan sebagai rumus.
 */
function text_(value) {
  const str = String(value === undefined || value === null ? "" : value);
  return str ? "'" + str : "";
}

function orderExists_(sheet, orderCode) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return false;
  return sheet
    .getRange(2, 2, lastRow - 1, 1)
    .getDisplayValues()
    .some((row) => row[0] === String(orderCode));
}

function getOrCreateSheet_(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight("bold");
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function saveProofToDrive_(orderCode, buyerName, proof) {
  const folders = DriveApp.getFoldersByName(DRIVE_FOLDER_NAME);
  const folder = folders.hasNext()
    ? folders.next()
    : DriveApp.createFolder(DRIVE_FOLDER_NAME);

  const safeBuyer = String(buyerName).replace(/[^\w\s-]/g, "").trim();
  const safeName = `${orderCode}_${safeBuyer}.${proof.extension}`;
  const blob = Utilities.newBlob(proof.bytes, proof.mimeType, safeName);
  const file = folder.createFile(blob);
  // Sengaja tidak dibagikan ke publik. Agar panitia lain bisa membuka bukti
  // transfer, bagikan folder "Bukti Transfer Jersey AFC" ke akun mereka.
  return file.getUrl();
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}
