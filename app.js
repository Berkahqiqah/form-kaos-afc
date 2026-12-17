/**
 * KONFIGURASI PANITIA AFC
 * Ubah nilai di bawah ini sesuai nomor WA panitia & rekening Bilistiwa.
 */
const CONFIG = {
  unitPrice: 70000,
  minDpPerItem: 35000,
  bankName: "BILISTIWA",
  bankAccountNumber: "Isi Nomor Rekening Bilistiwa di app.js",
  adminWhatsApp: "", // Contoh: "6281234567890" (tanpa tanda + atau spasi)
  closingDateIso: "2026-12-25T23:59:59+07:00",
};

const SIZE_SETS = {
  Dewasa: ["S", "M", "L", "XL", "XXL", "XXXL"],
  "Anak / Kids": ["Kids XS", "Kids S", "Kids M", "Kids L", "Kids XL"],
};

const state = {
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
};

const els = {
  form: document.getElementById("orderForm"),
  jerseyList: document.getElementById("jerseyItemsContainer"),
  addJerseyBtn: document.getElementById("addJerseyBtn"),
  specialCecep: document.getElementById("specialCecep"),
  needKidsCheck: document.getElementById("needKidsCheck"),
  investKurban: document.getElementById("investKurban"),
  freeNoticeBanner: document.getElementById("freeNoticeBanner"),
  paymentSectionContent: document.getElementById("paymentSectionContent"),
  proofReqMark: document.getElementById("proofReqMark"),
  bankAccountText: document.getElementById("bankAccountText"),
  transferAmountText: document.getElementById("transferAmountText"),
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
  summaryList: document.getElementById("summaryList"),
  sumQty: document.getElementById("sumQty"),
  sumTotal: document.getElementById("sumTotal"),
  sumPayLabel: document.getElementById("sumPayLabel"),
  sumPayNow: document.getElementById("sumPayNow"),
  sumRemRow: document.getElementById("sumRemRow"),
  sumRemAmount: document.getElementById("sumRemAmount"),
  optLunasPrice: document.getElementById("optLunasPrice"),
  optDpPrice: document.getElementById("optDpPrice"),
  optDpRem: document.getElementById("optDpRem"),
  receiptModal: document.getElementById("receiptModal"),
  receiptCode: document.getElementById("receiptCode"),
  receiptBody: document.getElementById("receiptBody"),
  closeModalBtn: document.getElementById("closeModalBtn"),
  sendWaBtn: document.getElementById("sendWaBtn"),
  copyReceiptBtn: document.getElementById("copyReceiptBtn"),
  printReceiptBtn: document.getElementById("printReceiptBtn"),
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

/* COUNTDOWN TO TANGGAL 25 */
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
  }

  tick();
  setInterval(tick, 1000);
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
          <span>Kaos #${index + 1}</span>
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
            placeholder="${item.category === "Dewasa" ? "Misal: ABU ZAID" : "Misal: ZAID"}"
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

function updateLivePreview() {
  const index = state.jerseys.findIndex((j) => j.id === state.activePreviewId);
  const item = state.jerseys[index] || state.jerseys[0];
  const displayIdx = index >= 0 ? index + 1 : 1;

  const cleanName = item.backName.trim() || "NAMA PUNGGUNG";
  const cleanNum = item.backNumber.trim() || "10";

  els.previewItemLabel.textContent = `Kaos #${displayIdx} • ${item.category}`;
  els.previewSizeBadge.textContent = `${item.size} (${item.category})`;
  els.svgPlayerName.textContent = cleanName;
  els.svgPlayerName.setAttribute("font-size", cleanName.length > 11 ? "24" : "32");
  els.svgPlayerNumber.textContent = cleanNum;
  els.svgPlayerNumber.setAttribute("font-size", cleanNum.length >= 3 ? "112" : "136");
}

function getSelectedPayType() {
  const checked = document.querySelector('input[name="payType"]:checked');
  return checked ? checked.value : "lunas";
}

function calculateBilling() {
  const qty = state.jerseys.length;
  const fullTotal = qty * CONFIG.unitPrice;
  const dpTotal = qty * CONFIG.minDpPerItem;
  const isFree = els.specialCecep.checked;
  const payType = getSelectedPayType();

  if (isFree) {
    return {
      qty,
      fullTotal,
      dpTotal,
      payNow: 0,
      remaining: 0,
      label: "Gratis (Khusus Pak Cecep Taufik)",
      isFree: true,
    };
  }

  if (payType === "dp") {
    return {
      qty,
      fullTotal,
      dpTotal,
      payNow: dpTotal,
      remaining: fullTotal - dpTotal,
      label: "DP Minimal 50%",
      isFree: false,
    };
  }

  return {
    qty,
    fullTotal,
    dpTotal,
    payNow: fullTotal,
    remaining: 0,
    label: "Bayar Lunas",
    isFree: false,
  };
}

function updatePricingAndSummary() {
  const bill = calculateBilling();

  els.freeNoticeBanner.classList.toggle("hidden", !bill.isFree);
  els.proofReqMark.classList.toggle("hidden", bill.isFree);

  els.optLunasPrice.textContent = formatRupiah(bill.fullTotal);
  els.optDpPrice.textContent = formatRupiah(bill.dpTotal);
  els.optDpRem.textContent = `Sisa ${formatRupiah(bill.fullTotal - bill.dpTotal)} saat kaos jadi`;

  els.transferAmountText.textContent = formatRupiah(bill.payNow);
  els.sumQty.textContent = String(bill.qty);
  els.sumTotal.textContent = bill.isFree ? "Rp 0 (Gratis)" : formatRupiah(bill.fullTotal);
  els.sumPayLabel.textContent = bill.isFree ? "Tagihan (Verifikasi Panitia)" : `Bayar Sekarang (${bill.label})`;
  els.sumPayNow.textContent = formatRupiah(bill.payNow);

  if (bill.remaining > 0) {
    els.sumRemRow.classList.remove("hidden");
    els.sumRemAmount.textContent = formatRupiah(bill.remaining);
  } else {
    els.sumRemRow.classList.add("hidden");
  }

  els.summaryList.innerHTML = state.jerseys
    .map((item, idx) => {
      const namePreview = item.backName.trim() || "(Belum diisi)";
      const numPreview = item.backNumber.trim() || "-";
      return `
        <li>
          <span>
            <strong>#${idx + 1} ${escapeHtml(item.size)}</strong> • ${escapeHtml(namePreview)} (#${escapeHtml(numPreview)})
          </span>
          <strong>${bill.isFree ? "Rp 0" : formatRupiah(CONFIG.unitPrice)}</strong>
        </li>
      `;
    })
    .join("");
}

/* FILE UPLOAD HANDLERS */
function handleProofFile(file) {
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

  if (file.type === "application/pdf") {
    els.proofThumb.src =
      "data:image/svg+xml;utf8," +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80" viewBox="0 0 80 80"><rect width="80" height="80" rx="10" fill="#ecfdf5"/><text x="40" y="46" text-anchor="middle" font-family="sans-serif" font-weight="bold" font-size="18" fill="#065f46">PDF</text></svg>`
      );
    state.proofDataUrl = "";
    els.uploadPlaceholder.classList.add("hidden");
    els.uploadPreview.classList.remove("hidden");
  } else {
    const reader = new FileReader();
    reader.onload = (ev) => {
      state.proofDataUrl = ev.target.result;
      els.proofThumb.src = state.proofDataUrl;
      els.uploadPlaceholder.classList.add("hidden");
      els.uploadPreview.classList.remove("hidden");
    };
    reader.readAsDataURL(file);
  }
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

  const bill = calculateBilling();
  if (!bill.isFree && !state.proofFile) {
    setFieldError("transferProof", "Bukti transfer ke Bilistiwa wajib diupload.");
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

/* RECEIPT & WHATSAPP BUILDER */
function buildReceiptAndOpenModal() {
  const buyerName = document.getElementById("buyerName").value.trim();
  const buyerRole = document.querySelector('input[name="buyerRole"]:checked').value;
  const buyerWa = document.getElementById("buyerWa").value.trim();
  const buyerGroup = document.getElementById("buyerGroup").value.trim();
  const orderNotes = document.getElementById("orderNotes").value.trim();
  const bill = calculateBilling();
  const orderCode = `AFC-${String(Date.now()).slice(-5)}`;

  const extraFlags = [];
  if (els.needKidsCheck.checked) extraFlags.push("Cek Kebutuhan Size Kids");
  if (els.investKurban.checked) extraFlags.push("Minat Program Investasi Kurban");
  if (els.specialCecep.checked) extraFlags.push("Khusus Pak Cecep Taufik (Gratis)");

  const jerseyHtml = state.jerseys
    .map(
      (item, idx) => `
      <div class="receipt-row">
        <span>Kaos #${idx + 1} (${escapeHtml(item.category)} • Lengan Pendek)</span>
        <strong>${escapeHtml(item.size)} • ${escapeHtml(item.backName)} #${escapeHtml(item.backNumber)}</strong>
      </div>
    `
    )
    .join("");

  els.receiptCode.textContent = orderCode;
  els.receiptBody.innerHTML = `
    <div class="receipt-box">
      <h4>Data Pemesan</h4>
      <div class="receipt-row"><span>Nama</span><strong>${escapeHtml(buyerName)}</strong></div>
      <div class="receipt-row"><span>Kategori</span><strong>${escapeHtml(buyerRole)}</strong></div>
      <div class="receipt-row"><span>No WhatsApp</span><strong>${escapeHtml(buyerWa)}</strong></div>
      ${buyerGroup ? `<div class="receipt-row"><span>Kelas / Kelompok</span><strong>${escapeHtml(buyerGroup)}</strong></div>` : ""}
    </div>

    <div class="receipt-box">
      <h4>Rincian Kaos (${bill.qty} Pcs)</h4>
      ${jerseyHtml}
    </div>

    <div class="receipt-box">
      <h4>Pembayaran (${escapeHtml(CONFIG.bankName)})</h4>
      <div class="receipt-row"><span>Skema</span><strong>${escapeHtml(bill.label)}</strong></div>
      <div class="receipt-row"><span>Nominal Dibayar</span><strong>${formatRupiah(bill.payNow)}</strong></div>
      ${bill.remaining > 0 ? `<div class="receipt-row"><span>Sisa Pelunasan</span><strong>${formatRupiah(bill.remaining)}</strong></div>` : ""}
      <div class="receipt-row">
        <span>Bukti Transfer</span>
        <strong>${state.proofFile ? escapeHtml(state.proofFile.name) : "Tidak dilampirkan (Mode Gratis)"}</strong>
      </div>
      ${extraFlags.length ? `<div class="receipt-row"><span>Catatan Program</span><strong>${escapeHtml(extraFlags.join(", "))}</strong></div>` : ""}
      ${orderNotes ? `<div class="receipt-row"><span>Catatan</span><strong>${escapeHtml(orderNotes)}</strong></div>` : ""}
    </div>
  `;

  const lines = [
    `*PEMESANAN KAOS AFC* (${orderCode})`,
    `Nama: ${buyerName} (${buyerRole})`,
    `No WA: ${buyerWa}`,
    buyerGroup ? `Kelas/Kelompok: ${buyerGroup}` : null,
    ``,
    `*Detail Kaos (${bill.qty} pcs • Lengan Pendek):*`,
    ...state.jerseys.map(
      (j, i) => `${i + 1}. ${j.category} | Size ${j.size} | Nama: ${j.backName} | No: ${j.backNumber}`
    ),
    ``,
    `*Pembayaran (${CONFIG.bankName}):*`,
    `Skema: ${bill.label}`,
    `Nominal: ${formatRupiah(bill.payNow)}`,
    bill.remaining > 0 ? `Sisa Pelunasan: ${formatRupiah(bill.remaining)}` : null,
    extraFlags.length ? `Info Tambahan: ${extraFlags.join(", ")}` : null,
    orderNotes ? `Catatan: ${orderNotes}` : null,
    state.proofFile ? `_Bukti TF (${state.proofFile.name}) siap saya lampirkan di chat ini._` : null,
  ].filter(Boolean);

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
  els.bankAccountText.textContent = `No. Rekening: ${CONFIG.bankAccountNumber}`;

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

  document.querySelectorAll('input[name="payType"]').forEach((r) => {
    r.addEventListener("change", updatePricingAndSummary);
  });

  els.specialCecep.addEventListener("change", updatePricingAndSummary);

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
    if (!validateForm()) return;
    buildReceiptAndOpenModal();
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

  els.printReceiptBtn.addEventListener("click", () => {
    window.print();
  });
}

initCountdown();
renderJerseys();
updateLivePreview();
updatePricingAndSummary();
initEvents();
