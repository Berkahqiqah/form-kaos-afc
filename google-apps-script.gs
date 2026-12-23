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

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);

  try {
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : "{}";
    const data = JSON.parse(raw);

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

    orderSheet.appendRow([
      now,
      data.orderCode || "",
      data.buyerName || "",
      data.buyerRole || "",
      data.buyerWa || "",
      data.buyerGroup || "",
      jerseys.length,
      jerseySummary,
      Number(data.subtotal || 0),
      Number(data.uniqueCode || 0),
      Number(data.totalTransfer || 0),
      data.orderNotes || "",
      proofUrl,
    ]);

    jerseys.forEach((j) => {
      itemsSheet.appendRow([
        now,
        data.orderCode || "",
        data.buyerName || "",
        data.buyerWa || "",
        j.category || "",
        "Lengan Pendek",
        j.size || "",
        j.backName || "",
        j.backNumber || "",
      ]);
    });

    return jsonResponse_({
      ok: true,
      orderCode: data.orderCode || "",
      proofUrl: proofUrl,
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
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return file.getUrl();
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}
