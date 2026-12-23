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
const CLOSING_DATE_ISO = "2026-12-25T23:59:59+07:00";
const CLOSING_GRACE_MS = 15 * 60 * 1000;

function doPost(e) {
  const lock = LockService.getScriptLock();

  try {
    lock.waitLock(20000);
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : "{}";
    const data = JSON.parse(raw);

    if (!data.orderCode) {
      return jsonResponse_({ ok: false, error: "Kode order kosong." });
    }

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

    let proofUrl = "";
    if (data.proofBase64 && data.proofMimeType) {
      proofUrl = saveProofToDrive_(
        data.orderCode || "AFC",
        data.buyerName || "Pemesan",
        data.proofFileName || "bukti-tf",
        data.proofMimeType,
        data.proofBase64
      );
    }

    const now = new Date();
    const jerseys = Array.isArray(data.jerseys) ? data.jerseys : [];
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
      text_(data.buyerRole),
      text_(data.buyerWa),
      text_(data.buyerGroup),
      jerseys.length,
      text_(jerseySummary),
      Number(data.subtotal || 0),
      Number(data.uniqueCode || 0),
      Number(data.totalTransfer || 0),
      text_(data.orderNotes),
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

function saveProofToDrive_(orderCode, buyerName, fileName, mimeType, base64Data) {
  const folders = DriveApp.getFoldersByName(DRIVE_FOLDER_NAME);
  const folder = folders.hasNext()
    ? folders.next()
    : DriveApp.createFolder(DRIVE_FOLDER_NAME);

  const bytes = Utilities.base64Decode(base64Data);
  const safeName = `${orderCode}_${buyerName.replace(/[^\w\s-]/g, "").trim()}_${fileName}`;
  const blob = Utilities.newBlob(bytes, mimeType, safeName);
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
