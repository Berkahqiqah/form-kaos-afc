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
const DRIVE_FOLDER_NAME = "Bukti Transfer Jersey AFC";
// Samakan dengan CONFIG.closingDateIso di app.js. Server memberi kelonggaran
// 15 menit untuk upload yang masih berjalan saat PO ditutup.
const CLOSING_DATE_ISO = "2026-12-31T23:59:59+07:00";
const CLOSING_GRACE_MS = 15 * 60 * 1000;

// Aturan pemeriksaan di server. Harga, kode unik, dan daftar size
// harus sama dengan app.js.
const UNIT_PRICE = 60000;
const UNIQUE_CODE = 66;
// Form versi lama memakai kode acak 100-499. Tetap diterima supaya pembeli yang
// halamannya sudah terbuka atau sudah transfer tidak ditolak.
const OLD_UNIQUE_CODE_MIN = 100;
const OLD_UNIQUE_CODE_MAX = 499;
const MAX_JERSEYS = 50;
const MAX_PROOF_BYTES = 5 * 1024 * 1024;
const SIZE_SETS = {
  Dewasa: ["XS", "S", "M", "L", "XL", "XXL"],
  "Anak / Kids": ["Kids S", "Kids M", "Kids L", "Kids XL"],
};

function doPost(e) {
  const lock = LockService.getScriptLock();

  try {
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : "{}";
    const data = JSON.parse(raw);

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
    const orderSheet = getOrCreateSheet_(ss, SHEET_ORDERS, [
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
    ]);

    const itemsSheet = getOrCreateSheet_(ss, SHEET_ITEMS, [
      "Waktu Input",
      "Kode Order",
      "Nama Pemesan",
      "No WhatsApp",
      "Kategori Ukuran",
      "Model Lengan",
      "Size",
      "Nama Punggung",
      "No Punggung",
    ]);

    // Pesanan yang sama (kirim ulang / koneksi putus) tidak dicatat dua kali.
    if (orderExists_(orderSheet, data.orderCode)) {
      return jsonResponse_({
        ok: true,
        duplicate: true,
        orderCode: data.orderCode,
      });
    }

    if (Date.now() > new Date(CLOSING_DATE_ISO).getTime() + CLOSING_GRACE_MS) {
      return jsonResponse_({ ok: false, error: "Pemesanan sudah ditutup." });
    }

    const proofUrl = saveProofToDrive_(data.orderCode, data.buyerName, proof);

    const now = new Date();
    const jerseys = data.jerseys;
    // Nominal dihitung ulang di server, tidak memakai angka kiriman browser.
    const subtotal = jerseys.length * UNIT_PRICE;
    const jerseySummary = jerseys
      .map(
        (j, i) =>
          `${i + 1}. ${j.category} | ${j.size} | ${j.backName} #${j.backNumber}`
      )
      .join("\n");

    // Rincian ditulis dulu, baris pesanan terakhir: kalau gagal di tengah,
    // pesanan belum dianggap tercatat sehingga masih bisa dikirim ulang.
    jerseys.forEach((j) => {
      itemsSheet.appendRow([
        now,
        text_(data.orderCode),
        text_(data.buyerName),
        text_(data.buyerWa),
        text_(j.category),
        "Lengan Pendek",
        text_(j.size),
        text_(j.backName),
        text_(j.backNumber),
      ]);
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
  if (!Array.isArray(data.jerseys) || data.jerseys.length < 1) {
    return "Pesanan jersey kosong.";
  }
  if (data.jerseys.length > MAX_JERSEYS) {
    return `Maksimal ${MAX_JERSEYS} jersey per pesanan.`;
  }
  const jerseysOk = data.jerseys.every((j) => {
    const sizes = j && Object.keys(SIZE_SETS).includes(j.category) ? SIZE_SETS[j.category] : [];
    const backName = String((j && j.backName) || "").trim();
    return (
      sizes.includes(j && j.size) &&
      backName.length >= 1 &&
      backName.length <= 16 &&
      /^\d{1,3}$/.test(String(j.backNumber || ""))
    );
  });
  return jerseysOk ? "" : "Data size, nama, atau nomor punggung tidak valid.";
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
