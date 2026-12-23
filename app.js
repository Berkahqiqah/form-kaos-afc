/**
 * KONFIGURASI PANITIA AFC
 * Ubah adminWhatsApp dan appsScriptUrl sesuai data panitia.
 */
const CONFIG = {
  unitPrice: 60000,
  // Kode unik diacak per pesanan dalam rentang ini agar transfer mudah dicocokkan.
  uniqueCodeMin: 100,
  uniqueCodeMax: 499,
  bankName: "BSI Bilistiwa Gedebage",
  bankAccountNumber: "500 000 6884",
  bankAccountRaw: "5000006884",
  adminWhatsApp: "6285221296217", // Contoh: "6281234567890" (tanpa tanda + atau spasi)
  appsScriptUrl:
    "https://script.google.com/macros/s/AKfycbxeQ2S5I0_Kcn2Rm4Q-cw9_4hpA78syYujbeKkYkdjtO3niXj094Y6klQRfoJqKDA/exec",
  closingDateIso: "2026-12-25T23:59:59+07:00",
};

const SIZE_SETS = {
  Dewasa: ["XS", "S", "M", "L", "XL", "XXL"],
  "Anak / Kids": ["Kids S", "Kids M", "Kids L", "Kids XL"],
};

const DRAFT_KEY = "afc-order-draft";

function randomInt(max) {
  return crypto.getRandomValues(new Uint32Array(1))[0] % max;
}

function createDraft() {
  // Tanpa karakter yang mirip (0/O, 1/I/L).
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 6; i++) suffix += chars[randomInt(chars.length)];
  return {
    orderCode: `AFC-${suffix}`,
    uniqueCode:
      CONFIG.uniqueCodeMin + randomInt(CONFIG.uniqueCodeMax - CONFIG.uniqueCodeMin + 1),
  };
}

/* Kode disimpan di browser supaya nominal tidak berubah kalau halaman
   dimuat ulang setelah pembeli transfer. */
function loadDraft() {
  try {
    const saved = JSON.parse(localStorage.getItem(DRAFT_KEY));
    if (
      saved &&
      /^AFC-[A-Z0-9]{6}$/.test(saved.orderCode) &&
      Number.isInteger(saved.uniqueCode) &&
      saved.uniqueCode >= CONFIG.uniqueCodeMin &&
      saved.uniqueCode <= CONFIG.uniqueCodeMax
    ) {
      return saved;
    }
  } catch {
    // Penyimpanan tidak tersedia: pakai kode baru.
  }
  const draft = createDraft();
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Diabaikan: kode tetap berlaku selama halaman terbuka.
  }
  return draft;
}

function forgetDraft() {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    // Diabaikan.
  }
}

function isClosed() {
  return Date.now() > new Date(CONFIG.closingDateIso).getTime();
}

const state = {
  draft: loadDraft(),
  isRecorded: false,
  jerseys: [
    {
      id: 1,
      category: "Dewasa",
      size: "L",
      backName: "",
      backNumber: "",
    },
  ],
  nextId: 2,
  activePreviewId: 1,
  proofFile: null,
  proofDataUrl: "",
  lastReceiptText: "",
  isSubmitting: false,
};

const els = {
  form: document.getElementById("orderForm"),
  jerseyList: document.getElementById("jerseyItemsContainer"),
  addJerseyBtn: document.getElementById("addJerseyBtn"),
  bankAccountText: document.getElementById("bankAccountText"),
  transferAmountText: document.getElementById("transferAmountText"),
  qrisAmountText: document.getElementById("qrisAmountText"),
  copyAccBtn: document.getElementById("copyAccBtn"),
  copyNominalBtn: document.getElementById("copyNominalBtn"),
  uploadZone: document.getElementById("uploadZone"),
  transferProof: document.getElementById("transferProof"),
  uploadPlaceholder: document.getElementById("uploadPlaceholder"),
  uploadPreview: document.getElementById("uploadPreview"),
  proofThumb: document.getElementById("proofThumb"),
  proofFileName: document.getElementById("proofFileName"),
  proofFileSize: document.getElementById("proofFileSize"),
  removeProofBtn: document.getElementById("removeProofBtn"),
  svgPlayerName: document.getElementById("svgPlayerName"),
  svgPlayerNumber: document.getElementById("svgPlayerNumber"),
  previewItemLabel: document.getElementById("previewItemLabel"),
  previewSizeBadge: document.getElementById("previewSizeBadge"),
  tabLiveSvg: document.getElementById("tabLiveSvg"),
  tabRealPhoto: document.getElementById("tabRealPhoto"),
  stageLiveSvg: document.getElementById("stageLiveSvg"),
  stageRealPhoto: document.getElementById("stageRealPhoto"),
  summaryList: document.getElementById("summaryList"),
  sumQty: document.getElementById("sumQty"),
  sumSubtotal: document.getElementById("sumSubtotal"),
  sumPayNow: document.getElementById("sumPayNow"),
  optLunasPrice: document.getElementById("optLunasPrice"),
  fullPaySub: document.getElementById("fullPaySub"),
  receiptModal: document.getElementById("receiptModal"),
  receiptCode: document.getElementById("receiptCode"),
  receiptBody: document.getElementById("receiptBody"),
  closeModalBtn: document.getElementById("closeModalBtn"),
  sendWaBtn: document.getElementById("sendWaBtn"),
  copyReceiptBtn: document.getElementById("copyReceiptBtn"),
  printReceiptBtn: document.getElementById("printReceiptBtn"),
  newOrderBtn: document.getElementById("newOrderBtn"),
  closedNotice: document.getElementById("closedNotice"),
  sumUniqueCode: document.getElementById("sumUniqueCode"),
  zoomModal: document.getElementById("zoomModal"),
  zoomTitle: document.getElementById("zoomTitle"),
  zoomImg: document.getElementById("zoomImg"),
  closeZoomBtn: document.getElementById("closeZoomBtn"),
  toast: document.getElementById("toast"),
};

function formatRupiah(amount) {
  return "Rp " + Number(amount).toLocaleString("id-ID");
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.remove("hidden");
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    els.toast.classList.add("hidden");
  }, 2600);
}

/* COUNTDOWN TO 25 DESEMBER 2026 */
function initCountdown() {
  const daysEl = document.getElementById("cdDays");
  const hoursEl = document.getElementById("cdHours");
  const minsEl = document.getElementById("cdMins");
  const secsEl = document.getElementById("cdSecs");
  const target = new Date(CONFIG.closingDateIso).getTime();

  function tick() {
    const diff = Math.max(0, target - Date.now());
    const d = Math.floor(diff / (1000 * 60 * 60 * 24));
    const h = Math.floor((diff / (1000 * 60 * 60)) % 24);
    const m = Math.floor((diff / (1000 * 60)) % 60);
    const s = Math.floor((diff / 1000) % 60);
    daysEl.textContent = String(d).padStart(2, "0");
    hoursEl.textContent = String(h).padStart(2, "0");
    minsEl.textContent = String(m).padStart(2, "0");
    secsEl.textContent = String(s).padStart(2, "0");

    if (isClosed()) {
      clearInterval(timer);
      els.closedNotice.classList.remove("hidden");
      updateSubmitButtons();
    }
  }

  const timer = setInterval(tick, 1000);
  tick();
}

/* JERSEY LIST RENDERING */
function renderJerseys() {
  els.jerseyList.innerHTML = "";

  state.jerseys.forEach((item, index) => {
    const isActive = item.id === state.activePreviewId;
    const card = document.createElement("div");
    card.className = `jersey-item${isActive ? " active-preview" : ""}`;
    card.dataset.id = String(item.id);

    const sizeButtons = SIZE_SETS[item.category]
      .map(
        (size) => `
          <button
            type="button"
            class="size-chip${item.size === size ? " selected" : ""}"
            data-action="select-size"
            data-size="${escapeHtml(size)}"
          >
            ${escapeHtml(size)}
          </button>
        `
      )
      .join("");

    card.innerHTML = `
      <div class="jersey-item-top">
        <div class="jersey-item-title">
          <span>Jersey #${index + 1}</span>
          <span class="sleeve-badge">Lengan Pendek</span>
        </div>
        <div class="jersey-actions">
          <button type="button" class="btn-mini" data-action="preview">
            ${isActive ? "Sedang Dipreview" : "Preview"}
          </button>
          ${
            state.jerseys.length > 1
              ? `<button type="button" class="btn-mini btn-mini-danger" data-action="remove">Hapus</button>`
              : ""
          }
        </div>
      </div>

      <div class="field-group">
        <label>Kategori Ukuran <span class="req">*</span></label>
        <div class="pill-radio-group">
          <label class="pill-radio">
            <input type="radio" name="cat-${item.id}" value="Dewasa" ${item.category === "Dewasa" ? "checked" : ""} />
            <span>Dewasa (Orang Tua)</span>
          </label>
          <label class="pill-radio">
            <input type="radio" name="cat-${item.id}" value="Anak / Kids" ${item.category === "Anak / Kids" ? "checked" : ""} />
            <span>Anak / Kids (Santri)</span>
          </label>
        </div>
      </div>

      <div class="field-group">
        <label>Pilih Size <span class="req">*</span></label>
        <div class="size-chips">${sizeButtons}</div>
      </div>

      <div class="field-row-2">
        <div class="field-group">
          <label for="backName-${item.id}">Nama Punggung <span class="req">*</span></label>
          <input
            type="text"
            id="backName-${item.id}"
            data-field="backName"
            maxlength="16"
            placeholder="${item.category === "Dewasa" ? "Misal: AYAH / ABU ZAID" : "Misal: ANAK / ZAID"}"
            value="${escapeHtml(item.backName)}"
          />
          <p class="field-error" id="err-backName-${item.id}"></p>
        </div>

        <div class="field-group">
          <label for="backNumber-${item.id}">No Punggung <span class="req">*</span></label>
          <input
            type="text"
            id="backNumber-${item.id}"
            data-field="backNumber"
            inputmode="numeric"
            maxlength="3"
            placeholder="Misal: 10 atau 123"
            value="${escapeHtml(item.backNumber)}"
          />
          <p class="field-error" id="err-backNumber-${item.id}"></p>
        </div>
      </div>
    `;

    card.addEventListener("focusin", () => {
      if (state.activePreviewId !== item.id) {
        state.activePreviewId = item.id;
        updateActivePreviewHighlight();
        updateLivePreview();
      }
    });

    card.addEventListener("click", (e) => {
      const actionBtn = e.target.closest("[data-action]");
      if (!actionBtn) return;

      const action = actionBtn.dataset.action;
      if (action === "preview") {
        state.activePreviewId = item.id;
        switchPreviewTab("svg");
        renderJerseys();
        updateLivePreview();
      } else if (action === "remove") {
        state.jerseys = state.jerseys.filter((j) => j.id !== item.id);
        if (state.activePreviewId === item.id) {
          state.activePreviewId = state.jerseys[0].id;
        }
        renderJerseys();
        updateLivePreview();
        updatePricingAndSummary();
      } else if (action === "select-size") {
        item.size = actionBtn.dataset.size;
        state.activePreviewId = item.id;
        renderJerseys();
        updateLivePreview();
        updatePricingAndSummary();
      }
    });

    card.querySelectorAll(`input[name="cat-${item.id}"]`).forEach((radio) => {
      radio.addEventListener("change", () => {
        item.category = radio.value;
        item.size = item.category === "Dewasa" ? "L" : "Kids M";
        state.activePreviewId = item.id;
        renderJerseys();
        updateLivePreview();
        updatePricingAndSummary();
      });
    });

    card.querySelectorAll("input[data-field]").forEach((input) => {
      input.addEventListener("input", () => {
        const field = input.dataset.field;
        if (field === "backNumber") {
          input.value = input.value.replace(/\D/g, "").slice(0, 3);
          item.backNumber = input.value;
        } else {
          item.backName = input.value.toUpperCase();
          input.value = item.backName;
        }
        clearFieldError(input.id);
        updateLivePreview();
        updatePricingAndSummary();
      });
    });

    els.jerseyList.appendChild(card);
  });
}

function updateActivePreviewHighlight() {
  els.jerseyList.querySelectorAll(".jersey-item").forEach((el) => {
    const id = Number(el.dataset.id);
    const active = id === state.activePreviewId;
    el.classList.toggle("active-preview", active);
    const btn = el.querySelector('[data-action="preview"]');
    if (btn) btn.textContent = active ? "Sedang Dipreview" : "Preview";
  });
}

function switchPreviewTab(tab) {
  const showSvg = tab === "svg";
  els.tabLiveSvg.classList.toggle("active", showSvg);
  els.tabRealPhoto.classList.toggle("active", !showSvg);
  els.tabLiveSvg.setAttribute("aria-selected", String(showSvg));
  els.tabRealPhoto.setAttribute("aria-selected", String(!showSvg));
  els.stageLiveSvg.classList.toggle("hidden", !showSvg);
  els.stageRealPhoto.classList.toggle("hidden", showSvg);
}

function updateLivePreview() {
  const index = state.jerseys.findIndex((j) => j.id === state.activePreviewId);
  const item = state.jerseys[index] || state.jerseys[0];
  const displayIdx = index >= 0 ? index + 1 : 1;

  const defaultName = item.category === "Dewasa" ? "AYAH" : "ANAK";
  const cleanName = item.backName.trim() || defaultName;
  const cleanNum = item.backNumber.trim() || "10";

  els.previewItemLabel.textContent = `Jersey #${displayIdx} • ${item.category}`;
  els.previewSizeBadge.textContent = `${item.size} (${item.category})`;
  els.svgPlayerName.textContent = cleanName;
  els.svgPlayerName.setAttribute("font-size", cleanName.length > 11 ? "25" : "34");
  els.svgPlayerNumber.textContent = cleanNum;
  els.svgPlayerNumber.setAttribute("font-size", cleanNum.length >= 3 ? "112" : "140");
}

function calculateBilling() {
  const qty = state.jerseys.length;
  const subtotal = qty * CONFIG.unitPrice;
  const uniqueCode = state.draft.uniqueCode;
  const payNow = subtotal + uniqueCode;

  return {
    qty,
    subtotal,
    uniqueCode,
    payNow,
  };
}

function updatePricingAndSummary() {
  const bill = calculateBilling();

  els.optLunasPrice.textContent = formatRupiah(bill.payNow);
  els.fullPaySub.textContent = `${bill.qty} jersey × ${formatRupiah(CONFIG.unitPrice)} (${formatRupiah(bill.subtotal)}) + kode unik Rp ${bill.uniqueCode}.`;

  els.transferAmountText.textContent = formatRupiah(bill.payNow);
  els.qrisAmountText.textContent = formatRupiah(bill.payNow);
  els.sumQty.textContent = String(bill.qty);
  els.sumSubtotal.textContent = formatRupiah(bill.subtotal);
  els.sumPayNow.textContent = formatRupiah(bill.payNow);
  els.sumUniqueCode.textContent = `+ ${formatRupiah(bill.uniqueCode)}`;

  els.summaryList.innerHTML = state.jerseys
    .map((item, idx) => {
      const namePreview = item.backName.trim() || "(Belum diisi)";
      const numPreview = item.backNumber.trim() || "-";
      return `
        <li>
          <span>
            <strong>#${idx + 1} ${escapeHtml(item.size)}</strong> • ${escapeHtml(namePreview)} (#${escapeHtml(numPreview)})
          </span>
          <strong>${formatRupiah(CONFIG.unitPrice)}</strong>
        </li>
      `;
    })
    .join("");
}

/* FILE UPLOAD HANDLERS */
function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Gagal membaca file bukti transfer."));
    reader.readAsDataURL(file);
  });
}

async function handleProofFile(file) {
  if (!file) return;
  const maxBytes = 5 * 1024 * 1024;
  const allowed = ["image/png", "image/jpeg", "image/jpg", "image/webp", "application/pdf"];
  if (!allowed.includes(file.type)) {
    setFieldError("transferProof", "Format file harus JPG, PNG, WEBP, atau PDF.");
    return;
  }
  if (file.size > maxBytes) {
    setFieldError("transferProof", "Ukuran file maksimal 5 MB.");
    return;
  }

  clearFieldError("transferProof");
  state.proofFile = file;
  els.proofFileName.textContent = file.name;
  els.proofFileSize.textContent = `${(file.size / 1024).toFixed(1)} KB`;

  try {
    state.proofDataUrl = await readFileAsDataUrl(file);
  } catch {
    state.proofDataUrl = "";
  }

  if (file.type === "application/pdf") {
    els.proofThumb.src =
      "data:image/svg+xml;utf8," +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80" viewBox="0 0 80 80"><rect width="80" height="80" rx="10" fill="#f0f9f3"/><text x="40" y="46" text-anchor="middle" font-family="sans-serif" font-weight="bold" font-size="18" fill="#17492b">PDF</text></svg>`
      );
  } else {
    els.proofThumb.src = state.proofDataUrl;
  }

  els.uploadPlaceholder.classList.add("hidden");
  els.uploadPreview.classList.remove("hidden");
}

function clearProofFile() {
  state.proofFile = null;
  state.proofDataUrl = "";
  els.transferProof.value = "";
  els.uploadPreview.classList.add("hidden");
  els.uploadPlaceholder.classList.remove("hidden");
}

/* VALIDATION HELPERS */
function setFieldError(id, msg) {
  const input = document.getElementById(id);
  const errEl = document.getElementById(`err-${id}`);
  if (input) input.classList.add("has-error");
  if (errEl) errEl.textContent = msg;
}

function clearFieldError(id) {
  const input = document.getElementById(id);
  const errEl = document.getElementById(`err-${id}`);
  if (input) input.classList.remove("has-error");
  if (errEl) errEl.textContent = "";
}

function validateForm() {
  let firstInvalid = null;

  const buyerName = document.getElementById("buyerName");
  if (!buyerName.value.trim()) {
    setFieldError("buyerName", "Nama pemesan wajib diisi.");
    firstInvalid = firstInvalid || buyerName;
  } else {
    clearFieldError("buyerName");
  }

  const buyerWa = document.getElementById("buyerWa");
  const waDigits = buyerWa.value.replace(/\D/g, "");
  if (waDigits.length < 9) {
    setFieldError("buyerWa", "Masukkan nomor WhatsApp aktif yang valid.");
    firstInvalid = firstInvalid || buyerWa;
  } else {
    clearFieldError("buyerWa");
  }

  state.jerseys.forEach((item) => {
    const nameInput = document.getElementById(`backName-${item.id}`);
    const numInput = document.getElementById(`backNumber-${item.id}`);

    if (!item.backName.trim()) {
      setFieldError(`backName-${item.id}`, "Nama punggung wajib diisi.");
      firstInvalid = firstInvalid || nameInput;
    } else {
      clearFieldError(`backName-${item.id}`);
    }

    if (!item.backNumber.trim()) {
      setFieldError(`backNumber-${item.id}`, "No punggung wajib diisi.");
      firstInvalid = firstInvalid || numInput;
    } else {
      clearFieldError(`backNumber-${item.id}`);
    }
  });

  if (!state.proofFile) {
    setFieldError("transferProof", "Bukti transfer / pembayaran QRIS wajib diupload.");
    firstInvalid = firstInvalid || els.uploadZone;
  } else {
    clearFieldError("transferProof");
  }

  if (firstInvalid) {
    firstInvalid.scrollIntoView({ behavior: "smooth", block: "center" });
    if (typeof firstInvalid.focus === "function") firstInvalid.focus();
    return false;
  }
  return true;
}

function setSubmittingState(loading) {
  state.isSubmitting = loading;
  updateSubmitButtons();
}

function updateSubmitButtons() {
  // Struk pesanan yang sudah tercatat tetap bisa dibuka setelah PO ditutup.
  const closed = isClosed() && !state.isRecorded;
  let label = "Kirim Pemesanan Jersey AFC";
  if (state.isSubmitting) label = "Mengirim Pesanan...";
  else if (state.isRecorded) label = "Lihat Struk Pesanan";
  else if (closed) label = "Pemesanan Sudah Ditutup";

  document.querySelectorAll(".btn-submit").forEach((btn) => {
    btn.disabled = state.isSubmitting || closed;
    const span = btn.querySelector("span");
    if (span) span.textContent = label;
  });
}

function startNewOrder() {
  forgetDraft();
  state.draft = loadDraft();
  state.isRecorded = false;
  state.lastReceiptText = "";
  const first = { id: state.nextId++, category: "Dewasa", size: "L", backName: "", backNumber: "" };
  state.jerseys = [first];
  state.activePreviewId = first.id;
  els.form.reset();
  clearProofFile();
  renderJerseys();
  updateLivePreview();
  updatePricingAndSummary();
  updateSubmitButtons();
  els.receiptModal.classList.add("hidden");
  els.form.scrollIntoView({ behavior: "smooth", block: "start" });
}

async function submitToGoogleSheet(payload) {
  if (!CONFIG.appsScriptUrl) {
    return { skipped: true, ok: false };
  }

  const response = await fetch(CONFIG.appsScriptUrl, {
    method: "POST",
    headers: {
      "Content-Type": "text/plain;charset=utf-8",
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return response.json();
}

/* RECEIPT & WHATSAPP BUILDER */
async function handleOrderSubmit() {
  if (state.isSubmitting) return;

  const buyerName = document.getElementById("buyerName").value.trim();
  const buyerRole = document.querySelector('input[name="buyerRole"]:checked').value;
  const buyerWa = document.getElementById("buyerWa").value.trim();
  const buyerGroup = document.getElementById("buyerGroup").value.trim();
  const orderNotes = document.getElementById("orderNotes").value.trim();
  const bill = calculateBilling();
  const orderCode = state.draft.orderCode;

  let sheetStatusHtml = "";
  let proofStored = false;

  if (CONFIG.appsScriptUrl) {
    setSubmittingState(true);
    try {
      let dataUrl = state.proofDataUrl;
      if (!dataUrl && state.proofFile) {
        dataUrl = await readFileAsDataUrl(state.proofFile);
      }
      const base64Part = dataUrl.includes(",") ? dataUrl.split(",")[1] : "";
      const result = await submitToGoogleSheet({
        orderCode,
        buyerName,
        buyerRole,
        buyerWa,
        buyerGroup,
        orderNotes,
        jerseys: state.jerseys.map((j) => ({
          category: j.category,
          size: j.size,
          backName: j.backName,
          backNumber: j.backNumber,
        })),
        subtotal: bill.subtotal,
        uniqueCode: bill.uniqueCode,
        totalTransfer: bill.payNow,
        proofFileName: state.proofFile.name,
        proofMimeType: state.proofFile.type,
        proofBase64: base64Part,
      });

      if (result && result.ok) {
        proofStored = true;
        state.isRecorded = true;
        forgetDraft();
        sheetStatusHtml = result.duplicate
          ? `<div class="sheet-status-banner warn">Pesanan dengan kode ini sudah tercatat sebelumnya, jadi tidak dicatat dua kali. Kalau ada data yang Anda ubah setelah pengiriman pertama, mohon kabari panitia lewat WhatsApp.</div>`
          : `<div class="sheet-status-banner ok">Data pesanan &amp; bukti transfer otomatis tersimpan di Spreadsheet panitia.</div>`;
      } else {
        sheetStatusHtml = `<div class="sheet-status-banner warn">Spreadsheet belum merespons (${escapeHtml(result?.error || "error")}). Silakan lanjut kirim ringkasan lewat WhatsApp di bawah.</div>`;
      }
    } catch (err) {
      sheetStatusHtml = `<div class="sheet-status-banner warn">Gagal mengirim ke Spreadsheet (${escapeHtml(err.message)}). Silakan kirim ringkasan &amp; bukti TF lewat WhatsApp di bawah.</div>`;
    } finally {
      setSubmittingState(false);
    }
  }

  const jerseyHtml = state.jerseys
    .map(
      (item, idx) => `
      <div class="receipt-row">
        <span>Jersey #${idx + 1} (${escapeHtml(item.category)} • Lengan Pendek)</span>
        <strong>${escapeHtml(item.size)} • ${escapeHtml(item.backName)} #${escapeHtml(item.backNumber)}</strong>
      </div>
    `
    )
    .join("");

  els.receiptCode.textContent = orderCode;
  els.receiptBody.innerHTML = `
    ${sheetStatusHtml}
    <div class="receipt-box">
      <h4>Data Pemesan</h4>
      <div class="receipt-row"><span>Nama</span><strong>${escapeHtml(buyerName)}</strong></div>
      <div class="receipt-row"><span>Kategori</span><strong>${escapeHtml(buyerRole)}</strong></div>
      <div class="receipt-row"><span>No WhatsApp</span><strong>${escapeHtml(buyerWa)}</strong></div>
      ${buyerGroup ? `<div class="receipt-row"><span>Kelas / Kelompok</span><strong>${escapeHtml(buyerGroup)}</strong></div>` : ""}
    </div>

    <div class="receipt-box">
      <h4>Rincian Jersey (${bill.qty} Pcs)</h4>
      ${jerseyHtml}
      ${orderNotes ? `<div class="receipt-row"><span>Catatan</span><strong>${escapeHtml(orderNotes)}</strong></div>` : ""}
    </div>

    <div class="receipt-box">
      <h4>Pembayaran (${escapeHtml(CONFIG.bankName)} / QRIS)</h4>
      <div class="receipt-row"><span>No. Rekening</span><strong>${escapeHtml(CONFIG.bankAccountNumber)}</strong></div>
      <div class="receipt-row"><span>Subtotal (${bill.qty} × ${formatRupiah(CONFIG.unitPrice)})</span><strong>${formatRupiah(bill.subtotal)}</strong></div>
      <div class="receipt-row"><span>Kode Unik Transfer</span><strong>+ Rp ${bill.uniqueCode}</strong></div>
      <div class="receipt-row"><span>Total Transfer (Full)</span><strong>${formatRupiah(bill.payNow)}</strong></div>
      <div class="receipt-row">
        <span>Bukti Transfer</span>
        <strong>${escapeHtml(state.proofFile.name)}</strong>
      </div>
    </div>
  `;

  const lines = [
    `*PENDAFTARAN JERSEY AFC* (${orderCode})`,
    `Nama: ${buyerName} (${buyerRole})`,
    `No WA: ${buyerWa}`,
    buyerGroup ? `Kelas/Kelompok: ${buyerGroup}` : null,
    ``,
    `*Detail Jersey (${bill.qty} pcs • Lengan Pendek):*`,
    ...state.jerseys.map(
      (j, i) => `${i + 1}. ${j.category} | Size ${j.size} | Nama: ${j.backName} | No: ${j.backNumber}`
    ),
    orderNotes ? `Catatan: ${orderNotes}` : null,
    ``,
    `*Pembayaran (${CONFIG.bankName} — ${CONFIG.bankAccountNumber} / QRIS):*`,
    `Subtotal: ${formatRupiah(bill.subtotal)}`,
    `Kode Unik: + Rp ${bill.uniqueCode}`,
    `Total Transfer (Full): ${formatRupiah(bill.payNow)}`,
    proofStored
      ? `Bukti TF: sudah terupload ke panitia (${state.proofFile.name})`
      : `_Bukti TF (${state.proofFile.name}) siap saya lampirkan di chat ini._`,
  ].filter((x) => x !== null);

  state.lastReceiptText = lines.join("\n");
  const encodedText = encodeURIComponent(state.lastReceiptText);
  const waTarget = CONFIG.adminWhatsApp
    ? `https://wa.me/${CONFIG.adminWhatsApp}?text=${encodedText}`
    : `https://wa.me/?text=${encodedText}`;
  els.sendWaBtn.href = waTarget;

  els.receiptModal.classList.remove("hidden");
}

/* EVENT BINDINGS */
function initEvents() {
  els.bankAccountText.textContent = CONFIG.bankAccountNumber;

  els.tabLiveSvg.addEventListener("click", () => switchPreviewTab("svg"));
  els.tabRealPhoto.addEventListener("click", () => switchPreviewTab("photo"));

  document.querySelectorAll("[data-zoom-src]").forEach((btn) => {
    btn.addEventListener("click", () => {
      els.zoomImg.src = btn.dataset.zoomSrc;
      els.zoomTitle.textContent = btn.dataset.zoomTitle || "Detail Gambar";
      els.zoomModal.classList.remove("hidden");
    });
  });

  els.closeZoomBtn.addEventListener("click", () => {
    els.zoomModal.classList.add("hidden");
  });

  els.zoomModal.addEventListener("click", (e) => {
    if (e.target === els.zoomModal) {
      els.zoomModal.classList.add("hidden");
    }
  });

  els.addJerseyBtn.addEventListener("click", () => {
    const newItem = {
      id: state.nextId++,
      category: "Anak / Kids",
      size: "Kids M",
      backName: "",
      backNumber: "",
    };
    state.jerseys.push(newItem);
    state.activePreviewId = newItem.id;
    renderJerseys();
    updateLivePreview();
    updatePricingAndSummary();
  });

  els.copyAccBtn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(CONFIG.bankAccountRaw);
      showToast(`No. Rekening ${CONFIG.bankAccountNumber} disalin.`);
    } catch {
      showToast(`No. Rekening BSI: ${CONFIG.bankAccountNumber}`);
    }
  });

  els.copyNominalBtn.addEventListener("click", async () => {
    const bill = calculateBilling();
    try {
      await navigator.clipboard.writeText(String(bill.payNow));
      showToast(`Nominal ${formatRupiah(bill.payNow)} disalin.`);
    } catch {
      showToast(`Nominal transfer: ${formatRupiah(bill.payNow)}`);
    }
  });

  els.transferProof.addEventListener("change", (e) => {
    handleProofFile(e.target.files[0]);
  });

  ["dragenter", "dragover"].forEach((evt) => {
    els.uploadZone.addEventListener(evt, (e) => {
      e.preventDefault();
      els.uploadZone.classList.add("dragover");
    });
  });

  ["dragleave", "drop"].forEach((evt) => {
    els.uploadZone.addEventListener(evt, (e) => {
      e.preventDefault();
      els.uploadZone.classList.remove("dragover");
    });
  });

  els.uploadZone.addEventListener("drop", (e) => {
    const file = e.dataTransfer?.files?.[0];
    if (file) handleProofFile(file);
  });

  els.removeProofBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    clearProofFile();
  });

  ["buyerName", "buyerWa"].forEach((id) => {
    const el = document.getElementById(id);
    el.addEventListener("input", () => clearFieldError(id));
  });

  els.form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (state.isRecorded) {
      els.receiptModal.classList.remove("hidden");
      return;
    }
    if (isClosed()) {
      updateSubmitButtons();
      showToast("Maaf, pemesanan sudah ditutup.");
      return;
    }
    if (!validateForm()) return;
    handleOrderSubmit();
  });

  els.closeModalBtn.addEventListener("click", () => {
    els.receiptModal.classList.add("hidden");
  });

  els.receiptModal.addEventListener("click", (e) => {
    if (e.target === els.receiptModal) {
      els.receiptModal.classList.add("hidden");
    }
  });

  els.copyReceiptBtn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(state.lastReceiptText);
      showToast("Ringkasan pesanan berhasil disalin!");
    } catch {
      showToast("Gagal menyalin otomatis, silakan salin manual.");
    }
  });

  els.newOrderBtn.addEventListener("click", () => {
    if (
      !state.isRecorded &&
      !confirm("Mulai pesanan baru? Pastikan pesanan ini sudah dikirim ke WhatsApp panitia.")
    ) {
      return;
    }
    startNewOrder();
  });

  els.printReceiptBtn.addEventListener("click", () => {
    window.print();
  });
}

initCountdown();
renderJerseys();
updateLivePreview();
updatePricingAndSummary();
initEvents();
