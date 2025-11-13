const API_BASE =
  (typeof window.__MALABAR_API__ === "string" && window.__MALABAR_API__.trim()) ||
  (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1"
    ? "http://localhost:4000/api"
    : "/api");

const selectors = {
  year: document.querySelector("[data-year]"),
  navToggle: document.querySelector(".nav-toggle"),
  primaryNav: document.querySelector(".primary-nav"),
  heroButtons: document.querySelectorAll(".hero-actions .button"),
  menuGrid: document.getElementById("menuGrid"),
  customerName: document.getElementById("customerName"),
  invoiceId: document.getElementById("invoiceId"),
  notes: document.getElementById("invoiceNotes"),
  lineItemsBody: document.getElementById("lineItemsBody"),
  addLineItemBtn: document.getElementById("addLineItemBtn"),
  clearInvoiceBtn: document.getElementById("clearInvoiceBtn"),
  subtotalDisplay: document.getElementById("subtotalDisplay"),
  grandTotalDisplay: document.getElementById("grandTotalDisplay"),
  saveInvoiceBtn: document.getElementById("saveInvoiceBtn"),
  printInvoiceBtn: document.getElementById("printInvoiceBtn"),
  savedInvoicesList: document.getElementById("savedInvoicesList"),
  qrContainer: document.getElementById("qrContainer"),
  shareableUrl: document.getElementById("shareableUrl"),
  copyUrlBtn: document.getElementById("copyUrlBtn"),
  paymentQrContainer: document.getElementById("paymentQrContainer"),
  upiId: document.getElementById("upiId"),
  paymentStatus: document.getElementById("paymentStatus"),
  markPaidBtn: document.getElementById("markPaidBtn"),
  generateReceiptBtn: document.getElementById("generateReceiptBtn"),
  printReceiptBtn: document.getElementById("printReceiptBtn"),
  receiptContainer: document.getElementById("receiptContainer"),
};

const currencyFormatter = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

const state = {
  invoiceId: "",
  customerName: "",
  notes: "",
  lineItems: [],
  paymentStatus: "pending",
  paymentMethod: "",
  paidAt: null,
};

const menuCatalog = new Map();
let autoSaveTimer = null;
const AUTO_SAVE_DELAY = 900;

function createLineItem(overrides = {}) {
  return {
    id:
      (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `line-${Date.now()}`) +
      Math.random().toString(16).slice(2),
    description: "",
    quantity: 1,
    unitPrice: 0,
    discount: 0,
    source: "custom",
    menuId: null,
    ...overrides,
  };
}

function formatCurrency(value) {
  const parsed = Number(value);
  return currencyFormatter.format(Number.isFinite(parsed) ? parsed : 0);
}

function calculateLineTotals(item) {
  const quantity = Number(item.quantity) || 0;
  const unitPrice = Number(item.unitPrice) || 0;
  const discount = Number(item.discount) || 0;
  const base = Math.max(quantity * unitPrice - discount, 0);
  const total = base;
  return { base, tax: 0, total };
}

function calculateInvoiceTotals() {
  return state.lineItems.reduce(
    (acc, item) => {
      const { base, tax, total } = calculateLineTotals(item);
      acc.subtotal += base;
      acc.taxTotal += tax;
      acc.grandTotal += total;
      return acc;
    },
    { subtotal: 0, taxTotal: 0, grandTotal: 0 }
  );
}

function renderTotals() {
  const totals = calculateInvoiceTotals();
  selectors.subtotalDisplay.textContent = formatCurrency(totals.subtotal);
  selectors.grandTotalDisplay.textContent = formatCurrency(totals.grandTotal);
  return totals;
}

function renderLineItems() {
  selectors.lineItemsBody.innerHTML = "";

  if (!state.lineItems.length) {
    state.lineItems.push(createLineItem());
  }

  state.lineItems.forEach((item) => {
    const { total } = calculateLineTotals(item);
    const row = document.createElement("tr");
    row.dataset.id = item.id;

    row.innerHTML = `
      <td>
        <input
          type="text"
          data-field="description"
          value="${item.description.replace(/"/g, "&quot;")}"
          placeholder="Item description"
        />
      </td>
      <td>
        <input type="number" min="0" step="1" data-field="quantity" value="${item.quantity}" />
      </td>
      <td>
        <input type="number" min="0" step="0.01" data-field="unitPrice" value="${item.unitPrice}" />
      </td>
      <td>
        <input type="number" min="0" step="0.01" data-field="discount" value="${item.discount}" />
      </td>
      <td class="line-total"><span data-line-total>${formatCurrency(total)}</span></td>
      <td>
        <button type="button" class="line-item-remove" data-remove="${item.id}">Remove</button>
      </td>
    `;

    row.querySelectorAll("input").forEach((input) => {
      input.addEventListener("input", handleLineItemInput);
    });
    row.querySelector("[data-remove]").addEventListener("click", handleRemoveLineItem);

    selectors.lineItemsBody.appendChild(row);
  });
}

function handleLineItemInput(event) {
  const input = event.target;
  const field = input.dataset.field;
  const row = input.closest("tr[data-id]");
  if (!row) return;
  const item = state.lineItems.find((line) => line.id === row.dataset.id);
  if (!item || !field) return;

  if (field === "description") {
    item.description = input.value;
  } else {
    const value = input.value === "" ? "" : Number(input.value);
    item[field] = Number.isNaN(value) ? 0 : value;
  }

  const { total } = calculateLineTotals(item);
  const totalEl = row.querySelector("[data-line-total]");
  if (totalEl) totalEl.textContent = formatCurrency(total);

  renderTotals();
  scheduleAutoSave();
}

function handleRemoveLineItem(event) {
  const id = event.currentTarget.dataset.remove;
  if (!id) return;
  state.lineItems = state.lineItems.filter((item) => item.id !== id);
  renderLineItems();
  renderTotals();
  scheduleAutoSave();
}

function resetInvoice() {
  state.invoiceId = "";
  state.customerName = "";
  state.notes = "";
  state.lineItems = [createLineItem()];
  state.paymentStatus = "pending";
  state.paymentMethod = "";
  state.paidAt = null;
  populateFormState();
  updateShareLink();
  if (selectors.receiptContainer) {
    selectors.receiptContainer.style.display = "none";
    if (selectors.printReceiptBtn) {
      selectors.printReceiptBtn.style.display = "none";
    }
  }
}

function populateFormState() {
  selectors.customerName.value = state.customerName;
  selectors.invoiceId.value = state.invoiceId;
  selectors.notes.value = state.notes;
  renderLineItems();
  renderTotals();
  updatePaymentQR();
  updatePaymentStatus();
}

function buildShareUrl(id) {
  const current = new URL(window.location.href);
  current.searchParams.set("invoice", id);
  return current.toString();
}

function generateUPIString(upiId, amount, merchantName = "Joel Restaurant") {
  const upiString = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(merchantName)}&am=${amount}&cu=INR&tn=Invoice ${state.invoiceId || "Payment"}`;
  return upiString;
}

async function updatePaymentQR() {
  if (!state.invoiceId || !selectors.paymentQrContainer) return;
  
  const totals = calculateInvoiceTotals();
  const amount = totals.grandTotal.toFixed(2);
  const upiId = selectors.upiId?.value.trim() || "joelrestaurant@paytm";
  
  if (amount <= 0) {
    selectors.paymentQrContainer.innerHTML = '<div class="qr-placeholder">Add items to generate payment QR.</div>';
    return;
  }
  
  const upiString = generateUPIString(upiId, amount);
  
  try {
    if (window.QRCode && typeof window.QRCode.toDataURL === "function") {
      const dataUrl = await window.QRCode.toDataURL(upiString, {
        width: 280,
        margin: 2,
        color: { dark: "#1e293b", light: "#ffffff" },
      });
      selectors.paymentQrContainer.innerHTML = `
        <img src="${dataUrl}" alt="UPI Payment QR Code" class="qr-image" />
        <p class="payment-amount">Amount: ${formatCurrency(amount)}</p>
      `;
    } else {
      selectors.paymentQrContainer.innerHTML = '<div class="qr-placeholder">QR library not loaded.</div>';
    }
  } catch (error) {
    console.error("Payment QR generation failed:", error);
    selectors.paymentQrContainer.innerHTML = '<div class="qr-placeholder">Unable to generate payment QR.</div>';
  }
}

function updatePaymentStatus() {
  if (!selectors.paymentStatus) return;
  
  const status = state.paymentStatus || "pending";
  const badgeClass = status === "paid" ? "paid" : "pending";
  const badgeText = status === "paid" ? "Payment Received" : "Payment Pending";
  
  selectors.paymentStatus.innerHTML = `<span class="status-badge ${badgeClass}">${badgeText}</span>`;
  
  if (selectors.markPaidBtn) {
    selectors.markPaidBtn.style.display = status === "paid" ? "none" : "block";
  }
  
  if (selectors.generateReceiptBtn) {
    selectors.generateReceiptBtn.disabled = status !== "paid";
  }
}

async function markAsPaid() {
  if (!state.invoiceId) {
    alert("Please save the invoice first.");
    return;
  }
  
  const paymentMethod = prompt("Payment method (UPI/Cash/Card):", "UPI") || "UPI";
  
  try {
    const res = await fetch(`${API_BASE}/invoices/${encodeURIComponent(state.invoiceId)}/payment`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        paymentStatus: "paid",
        paymentMethod: paymentMethod,
      }),
    });
    
    if (!res.ok) throw new Error("Failed to update payment status");
    
    const data = await res.json();
    state.paymentStatus = "paid";
    state.paymentMethod = paymentMethod;
    state.paidAt = data.paidAt;
    
    updatePaymentStatus();
    alert("Payment marked as received!");
  } catch (error) {
    console.error(error);
    alert("Unable to update payment status. Please try again.");
  }
}

function generateReceipt() {
  if (!state.invoiceId || state.paymentStatus !== "paid") {
    alert("Payment must be confirmed before generating receipt.");
    return;
  }
  
  const totals = calculateInvoiceTotals();
  const receiptHTML = `
    <div class="receipt">
      <div class="receipt-header">
        <h2>Joel Restaurant</h2>
        <p>Food Billing Receipt</p>
        <p class="receipt-id">Invoice #${state.invoiceId}</p>
      </div>
      <div class="receipt-body">
        <div class="receipt-section">
          <p><strong>Customer:</strong> ${state.customerName || "Guest"}</p>
          <p><strong>Date:</strong> ${new Date().toLocaleString("en-IN")}</p>
          ${state.paidAt ? `<p><strong>Paid At:</strong> ${new Date(state.paidAt).toLocaleString("en-IN")}</p>` : ""}
          <p><strong>Payment Method:</strong> ${state.paymentMethod || "UPI"}</p>
        </div>
        <table class="receipt-table">
          <thead>
            <tr>
              <th>Item</th>
              <th>Qty</th>
              <th>Price</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            ${state.lineItems.map(item => {
              const lineTotal = calculateLineTotals(item).total;
              return `
                <tr>
                  <td>${item.description || "Item"}</td>
                  <td>${item.quantity}</td>
                  <td>${formatCurrency(item.unitPrice)}</td>
                  <td>${formatCurrency(lineTotal)}</td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
        <div class="receipt-totals">
          <div class="receipt-total-row">
            <span>Subtotal:</span>
            <span>${formatCurrency(totals.subtotal)}</span>
          </div>
          <div class="receipt-total-row grand">
            <span>Grand Total:</span>
            <span>${formatCurrency(totals.grandTotal)}</span>
          </div>
        </div>
        ${state.notes ? `<div class="receipt-notes"><p><strong>Notes:</strong> ${state.notes}</p></div>` : ""}
        <div class="receipt-footer">
          <p>Thank you for dining with us!</p>
          <p>Visit us again at Joel Restaurant</p>
        </div>
      </div>
    </div>
  `;
  
  if (selectors.receiptContainer) {
    selectors.receiptContainer.innerHTML = receiptHTML;
    selectors.receiptContainer.style.display = "block";
    if (selectors.printReceiptBtn) {
      selectors.printReceiptBtn.style.display = "block";
    }
  }
}

function printReceipt() {
  const receiptContent = selectors.receiptContainer.innerHTML;
  const printWindow = window.open("", "_blank");
  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <title>Receipt - Joel Restaurant</title>
        <style>
          body { font-family: Arial, sans-serif; padding: 20px; }
          .receipt { max-width: 400px; margin: 0 auto; }
          .receipt-header { text-align: center; border-bottom: 2px solid #000; padding-bottom: 10px; margin-bottom: 20px; }
          .receipt-table { width: 100%; border-collapse: collapse; margin: 20px 0; }
          .receipt-table th, .receipt-table td { padding: 8px; text-align: left; border-bottom: 1px solid #ddd; }
          .receipt-totals { margin-top: 20px; border-top: 2px solid #000; padding-top: 10px; }
          .receipt-total-row { display: flex; justify-content: space-between; margin: 5px 0; }
          .receipt-total-row.grand { font-weight: bold; font-size: 1.2em; }
          .receipt-footer { text-align: center; margin-top: 30px; padding-top: 20px; border-top: 1px solid #ddd; }
        </style>
      </head>
      <body>${receiptContent}</body>
    </html>
  `);
  printWindow.document.close();
  printWindow.print();
}

function updateShareLink() {
  if (!state.invoiceId) {
    selectors.shareableUrl.value = "";
    selectors.qrContainer.innerHTML = '<div class="qr-placeholder">Save invoice to view QR.</div>';
    history.replaceState({}, "", window.location.pathname);
    return;
  }

  const url = buildShareUrl(state.invoiceId);
  selectors.shareableUrl.value = url;
  history.replaceState({}, "", `?invoice=${state.invoiceId}`);

  if (window.QRCode && typeof window.QRCode.toDataURL === "function") {
    window.QRCode.toDataURL(url, { width: 256, margin: 2, color: { dark: "#0f4f47", light: "#ffffffff" } })
      .then((dataUrl) => {
        selectors.qrContainer.innerHTML = `<img src="${dataUrl}" alt="Invoice QR" class="qr-image" />`;
      })
      .catch(() => {
        selectors.qrContainer.innerHTML = '<div class="qr-placeholder">Unable to generate QR code.</div>';
      });
  }
}

function setStateFromInvoice(invoice) {
  state.invoiceId = invoice.id;
  state.customerName = invoice.customerName || "";
    state.notes = invoice.notes || "";
    state.lineItems = Array.isArray(invoice.lineItems) && invoice.lineItems.length ? invoice.lineItems : [createLineItem()];
    state.paymentStatus = invoice.paymentStatus || "pending";
    state.paymentMethod = invoice.paymentMethod || "";
    state.paidAt = invoice.paidAt || null;
}

async function loadInvoiceFromBackend(id) {
  try {
    const res = await fetch(`${API_BASE}/invoices/${encodeURIComponent(id)}`);
    if (!res.ok) throw new Error(`Invoice ${id} not found`);
    const invoice = await res.json();
    setStateFromInvoice(invoice);
    populateFormState();
    updateShareLink();
    updatePaymentQR();
    updatePaymentStatus();
  } catch (error) {
    console.error(error);
    alert("Unable to load invoice. It may have been removed.");
    resetInvoice();
  }
}

async function fetchSavedInvoices() {
  selectors.savedInvoicesList.innerHTML = '<li class="help-text">Loading invoices…</li>';
  try {
    const res = await fetch(`${API_BASE}/invoices`);
    if (!res.ok) throw new Error("Failed to fetch invoices");
    const data = await res.json();
    renderSavedInvoices(data);
  } catch (error) {
    console.error(error);
    selectors.savedInvoicesList.innerHTML = '<li class="help-text">Unable to fetch invoices from the backend.</li>';
  }
}

function renderSavedInvoices(invoices) {
  selectors.savedInvoicesList.innerHTML = "";
  if (!invoices.length) {
    selectors.savedInvoicesList.innerHTML = '<li class="help-text">No invoices saved yet.</li>';
    return;
  }

  invoices.forEach((invoice) => {
    const item = document.createElement("li");
    item.className = "saved-item";
    item.innerHTML = `
      <div class="saved-item-info">
        <span class="saved-item-title">${invoice.customerName || "Untitled invoice"}</span>
        <span class="saved-item-meta">
          Updated ${new Date(invoice.updatedAt).toLocaleString()} • ${formatCurrency(invoice.totals?.grandTotal || 0)}
        </span>
      </div>
      <div class="saved-item-actions">
        <button type="button" class="button secondary" data-load="${invoice.id}">Load</button>
        <button type="button" class="button ghost" data-delete="${invoice.id}">Delete</button>
      </div>
    `;

    item.querySelector("[data-load]").addEventListener("click", () => loadInvoiceFromBackend(invoice.id));
    item.querySelector("[data-delete]").addEventListener("click", () => deleteInvoice(invoice.id));

    selectors.savedInvoicesList.appendChild(item);
  });
}

async function deleteInvoice(id) {
  if (!confirm("Delete this invoice from the backend?")) return;
  try {
    const res = await fetch(`${API_BASE}/invoices/${encodeURIComponent(id)}`, { method: "DELETE" });
    if (!res.ok) throw new Error("Delete failed");
    if (state.invoiceId === id) resetInvoice();
    fetchSavedInvoices();
  } catch (error) {
    console.error(error);
    alert("Unable to delete invoice. Please try again.");
  }
}

function handleAddLineItem() {
  state.lineItems.push(createLineItem());
  renderLineItems();
  renderTotals();
  scheduleAutoSave();
}

function handleMenuAdd(menuId) {
  const item = menuCatalog.get(menuId);
  if (!item) return;
  const line = createLineItem({
    description: item.name,
    quantity: 1,
    unitPrice: item.price,
    discount: 0,
    source: "menu",
    menuId,
  });
  state.lineItems.push(line);
  renderLineItems();
  renderTotals();
  scheduleAutoSave();
}

function createMenuCard(entry) {
  const card = document.createElement("article");
  card.className = "menu-card";
  card.innerHTML = `
    <img src="${entry.image}" alt="${entry.name}" loading="lazy" />
    <div class="menu-card-body">
      <h3>${entry.name}</h3>
      <p>${entry.description}</p>
      <div class="menu-card-meta">
        <span>${formatCurrency(entry.price)} (Approx.)</span>
      </div>
      <button type="button" class="button secondary" data-menu-id="${entry.id}">Add to invoice</button>
    </div>
  `;
  card.querySelector("[data-menu-id]").addEventListener("click", () => handleMenuAdd(entry.id));
  return card;
}

async function fetchMenu() {
  selectors.menuGrid.innerHTML = '<div class="help-text">Loading signature dishes…</div>';
  try {
    const res = await fetch(`${API_BASE}/menu`);
    if (!res.ok) throw new Error("Unable to fetch menu");
    const menu = await res.json();
    selectors.menuGrid.innerHTML = "";
    menu.forEach((dish) => {
      menuCatalog.set(dish.id, dish);
      selectors.menuGrid.appendChild(createMenuCard(dish));
    });
  } catch (error) {
    console.error(error);
    selectors.menuGrid.innerHTML =
      '<div class="help-text">Menu could not be loaded. Check backend availability.</div>';
  }
}

async function persistInvoice({ showAlert = false, silent = false } = {}) {
  if (!shouldPersist()) {
    return null;
  }

  const totals = renderTotals();

  const payload = {
    customerName: selectors.customerName.value.trim(),
    suiteNumber: "",
    tableNumber: "",
    checkInDate: "",
    checkOutDate: "",
    notes: selectors.notes.value.trim(),
    lineItems: state.lineItems,
    totals,
    paymentStatus: state.paymentStatus || "pending",
    paymentMethod: state.paymentMethod || "",
    paidAt: state.paidAt || null,
  };

  const method = state.invoiceId ? "PUT" : "POST";
  const endpoint = state.invoiceId
    ? `${API_BASE}/invoices/${encodeURIComponent(state.invoiceId)}`
    : `${API_BASE}/invoices`;

  if (!silent) {
    selectors.saveInvoiceBtn.disabled = true;
    selectors.saveInvoiceBtn.textContent = method === "POST" ? "Saving…" : "Updating…";
  }

  try {
    const res = await fetch(endpoint, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error("Failed to save invoice");
    const saved = await res.json();
    if (saved.id) {
      state.invoiceId = saved.id;
      selectors.invoiceId.value = saved.id;
    }
    updateShareLink();
    updatePaymentQR();
    updatePaymentStatus();
    fetchSavedInvoices();
    if (showAlert) {
      alert(`Invoice saved with ID ${state.invoiceId}`);
    }
    return saved;
  } catch (error) {
    console.error(error);
    if (showAlert) {
      alert("Unable to save invoice. Please verify backend connectivity.");
    }
    return null;
  } finally {
    if (!silent) {
      selectors.saveInvoiceBtn.disabled = false;
      selectors.saveInvoiceBtn.textContent = "Save Invoice";
    }
  }
}

async function saveInvoice() {
  if (autoSaveTimer) {
    clearTimeout(autoSaveTimer);
    autoSaveTimer = null;
  }
  await persistInvoice({ showAlert: true, silent: false });
}

function initNavToggle() {
  if (!selectors.navToggle || !selectors.primaryNav) return;
  selectors.navToggle.addEventListener("click", () => {
    const expanded = selectors.navToggle.getAttribute("aria-expanded") === "true";
    selectors.navToggle.setAttribute("aria-expanded", String(!expanded));
    selectors.primaryNav.dataset.open = String(!expanded);
  });

  selectors.primaryNav.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      selectors.navToggle.setAttribute("aria-expanded", "false");
      selectors.primaryNav.dataset.open = "false";
    });
  });

  document.addEventListener("click", (event) => {
    if (
      selectors.primaryNav.dataset.open === "true" &&
      !selectors.primaryNav.contains(event.target) &&
      !selectors.navToggle.contains(event.target)
    ) {
      selectors.navToggle.setAttribute("aria-expanded", "false");
      selectors.primaryNav.dataset.open = "false";
    }
  });
}

function initEventListeners() {
  selectors.customerName.addEventListener("input", (event) => {
    state.customerName = event.target.value;
    scheduleAutoSave();
  });
  selectors.notes.addEventListener("input", (event) => {
    state.notes = event.target.value;
    scheduleAutoSave();
  });

  selectors.addLineItemBtn.addEventListener("click", handleAddLineItem);
  selectors.clearInvoiceBtn.addEventListener("click", () => {
    if (confirm("Clear the current invoice? Unsaved changes will be lost.")) {
      resetInvoice();
    }
  });

  selectors.saveInvoiceBtn.addEventListener("click", saveInvoice);
  selectors.printInvoiceBtn.addEventListener("click", () => window.print());

  selectors.copyUrlBtn.addEventListener("click", async () => {
    if (!selectors.shareableUrl.value) return;
    try {
      await navigator.clipboard.writeText(selectors.shareableUrl.value);
      selectors.copyUrlBtn.textContent = "Copied!";
      setTimeout(() => (selectors.copyUrlBtn.textContent = "Copy link"), 1500);
    } catch (error) {
      console.error(error);
      alert("Unable to copy. Please copy the link manually.");
    }
  });

  if (selectors.markPaidBtn) {
    selectors.markPaidBtn.addEventListener("click", markAsPaid);
  }

  if (selectors.generateReceiptBtn) {
    selectors.generateReceiptBtn.addEventListener("click", generateReceipt);
  }

  if (selectors.printReceiptBtn) {
    selectors.printReceiptBtn.addEventListener("click", printReceipt);
  }

  if (selectors.upiId) {
    selectors.upiId.addEventListener("input", () => {
      if (state.invoiceId) {
        updatePaymentQR();
      }
    });
  }
}

async function hydrateFromQuery() {
  const params = new URLSearchParams(window.location.search);
  const invoiceId = params.get("invoice");
  if (invoiceId) {
    await loadInvoiceFromBackend(invoiceId);
  }
}

function init() {
  if (selectors.year) {
    selectors.year.textContent = String(new Date().getFullYear());
  }

  state.lineItems = [createLineItem()];
  populateFormState();
  updateShareLink();

  initNavToggle();
  initEventListeners();

  fetchMenu();
  fetchSavedInvoices();
  hydrateFromQuery();
}

document.addEventListener("DOMContentLoaded", init);

function shouldPersist() {
  if (state.invoiceId) return true;
  if (state.customerName.trim() || selectors.notes.value.trim()) return true;
  return state.lineItems.some((item) => {
    const qty = Number(item.quantity) || 0;
    const price = Number(item.unitPrice) || 0;
    const discount = Number(item.discount) || 0;
    const hasDescription = item.description && item.description.trim().length > 0;
    return (qty > 0 && price > 0) || discount > 0 || hasDescription;
  });
}

function scheduleAutoSave() {
  if (!shouldPersist()) return;
  if (autoSaveTimer) {
    clearTimeout(autoSaveTimer);
  }
  autoSaveTimer = setTimeout(() => {
    persistInvoice({ silent: true }).finally(() => {
      autoSaveTimer = null;
    });
  }, AUTO_SAVE_DELAY);
}

