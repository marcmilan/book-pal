// app.js — Expense Tracker main application logic

// ─── State ───────────────────────────────────────────────────
const state = {
  expenses: [],
  merchants: [],       // cached merchant history for autocomplete
  currentExpense: null,
  receiptFile: null,   // File object for the current scan
  isConfigured: false,
};

// ─── DOM helpers ─────────────────────────────────────────────
const $ = id => document.getElementById(id);
const show = el => el.classList.remove('hidden');
const hide = el => el.classList.add('hidden');

// ─── Init ────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  populateCategorySelects();
  setDefaultDates();
  setupEventListeners();

  state.isConfigured = initSupabase();
  if (!state.isConfigured) {
    showSettingsView();
    showToast('Enter your Supabase credentials to get started', 'info');
  } else {
    await refreshExpenses();
    state.merchants = await fetchMerchantHistory().catch(() => []);
  }
});

// ─── Category selects ────────────────────────────────────────
function populateCategorySelects() {
  const html = CATEGORIES.map(c =>
    `<option value="${c.name}">${c.icon} ${c.name}</option>`
  ).join('');
  ['scan-category', 'manual-category', 'detail-category'].forEach(id => {
    const el = $(id);
    if (el) el.innerHTML = html;
  });
}

function setDefaultDates() {
  const now = localDateTimeValue(new Date());
  ['scan-date', 'manual-date'].forEach(id => {
    const el = $(id);
    if (el) el.value = now;
  });
}

// ─── Event listeners ─────────────────────────────────────────
function setupEventListeners() {
  // Settings
  $('settings-btn').addEventListener('click', toggleSettingsView);
  $('save-config-btn').addEventListener('click', handleSaveConfig);

  // Add modal
  $('add-btn').addEventListener('click', openAddModal);
  $('close-add-modal').addEventListener('click', closeAddModal);
  $('add-modal').addEventListener('click', e => {
    if (e.target === $('add-modal')) closeAddModal();
  });

  // Method tabs
  document.querySelectorAll('.method-tab').forEach(btn => {
    btn.addEventListener('click', () => switchMethodTab(btn.dataset.tab));
  });

  // Receipt scan
  $('scan-area').addEventListener('click', () => $('receipt-input').click());
  $('receipt-input').addEventListener('change', handleReceiptSelected);
  $('save-scan-btn').addEventListener('click', handleSaveScan);

  // Manual entry
  $('manual-merchant').addEventListener('input', handleMerchantInput);
  $('manual-merchant').addEventListener('blur', () => {
    setTimeout(() => hide($('merchant-autocomplete')), 150);
  });
  $('save-manual-btn').addEventListener('click', handleSaveManual);

  // Detail modal
  $('close-detail-modal').addEventListener('click', closeDetailModal);
  $('detail-modal').addEventListener('click', e => {
    if (e.target === $('detail-modal')) closeDetailModal();
  });
  $('delete-expense-btn').addEventListener('click', handleDeleteExpense);
  // Note: save-detail-btn is dynamically created in openDetailModal and wired there.
}

// ─── Settings ────────────────────────────────────────────────
function toggleSettingsView() {
  const settingsView = $('view-settings');
  if (settingsView.classList.contains('hidden')) {
    showSettingsView();
  } else {
    hideSettingsView();
  }
}

function showSettingsView() {
  hide($('view-list'));
  show($('view-settings'));
  $('supabase-url').value = localStorage.getItem('supabase_url') || '';
  $('supabase-key').value = localStorage.getItem('supabase_anon_key') || '';
}

function hideSettingsView() {
  show($('view-list'));
  hide($('view-settings'));
}

async function handleSaveConfig() {
  const url = $('supabase-url').value.trim();
  const key = $('supabase-key').value.trim();
  if (!url || !key) { showToast('Both fields are required', 'error'); return; }
  if (!url.startsWith('https://')) { showToast('URL must start with https://', 'error'); return; }

  localStorage.setItem('supabase_url', url);
  localStorage.setItem('supabase_anon_key', key);
  state.isConfigured = initSupabase();

  showToast('Configuration saved!', 'success');
  hideSettingsView();
  await refreshExpenses();
  state.merchants = await fetchMerchantHistory().catch(() => []);
}

// ─── Expense list ────────────────────────────────────────────
async function refreshExpenses() {
  $('expenses-list').innerHTML = '<div class="loading">Loading...</div>';
  try {
    state.expenses = await fetchExpenses(200);
    renderExpenseList();
    renderMonthlyTotal();
  } catch (err) {
    console.error(err);
    $('expenses-list').innerHTML =
      '<div class="loading error">Failed to load expenses.<br>Check your Supabase credentials.</div>';
  }
}

function renderExpenseList() {
  const list = $('expenses-list');
  if (!state.expenses.length) {
    list.innerHTML = '<div class="empty-state"><div class="empty-icon">📋</div><p>No expenses yet</p><p class="empty-hint">Tap + to add your first one</p></div>';
    return;
  }

  // Group by date label
  const groups = {};
  const today    = dateLabel(new Date());
  const yesterday = dateLabel(new Date(Date.now() - 86400000));

  for (const exp of state.expenses) {
    const d = new Date(exp.date_time);
    const label = dateLabel(d);
    const groupKey = label === today ? 'Today'
      : label === yesterday ? 'Yesterday'
      : formatGroupDate(d);
    if (!groups[groupKey]) groups[groupKey] = [];
    groups[groupKey].push(exp);
  }

  let html = '';
  for (const [group, items] of Object.entries(groups)) {
    const groupTotal = items.reduce((s, e) => s + parseFloat(e.amount), 0);
    html += `
      <div class="expense-group">
        <div class="group-header">
          <span class="group-label">${group}</span>
          <span class="group-total">${formatCurrency(groupTotal)}</span>
        </div>
        ${items.map(renderExpenseRow).join('')}
      </div>`;
  }
  list.innerHTML = html;

  // Attach tap handlers
  list.querySelectorAll('.expense-row').forEach(row => {
    row.addEventListener('click', () => {
      const exp = state.expenses.find(e => e.id === row.dataset.id);
      if (exp) openDetailModal(exp);
    });
  });
}

function renderExpenseRow(exp) {
  const icon = getCategoryIcon(exp.category);
  const time = formatTime(new Date(exp.date_time));
  return `
    <div class="expense-row" data-id="${exp.id}">
      <div class="expense-icon">${icon}</div>
      <div class="expense-info">
        <div class="expense-merchant">${escapeHtml(exp.merchant_name)}</div>
        <div class="expense-meta">${escapeHtml(exp.category || 'Other')} · ${time}</div>
      </div>
      <div class="expense-amount">${formatCurrency(exp.amount)}</div>
      ${exp.receipt_url ? '<div class="receipt-indicator">📷</div>' : ''}
    </div>`;
}

function renderMonthlyTotal() {
  const now = new Date();
  const month = now.toISOString().slice(0, 7); // "YYYY-MM"
  const total = state.expenses
    .filter(e => e.date_time.slice(0, 7) === month)
    .reduce((s, e) => s + parseFloat(e.amount), 0);

  const monthName = now.toLocaleString('default', { month: 'long' });
  $('monthly-total').textContent = `${monthName} · ${formatCurrency(total)}`;
}

// ─── Add modal ───────────────────────────────────────────────
function openAddModal() {
  if (!state.isConfigured) { showToast('Set up Supabase first', 'error'); showSettingsView(); return; }
  setDefaultDates();
  resetScanTab();
  resetManualForm();
  switchMethodTab('scan');
  show($('add-modal'));
  document.body.style.overflow = 'hidden';
}

function closeAddModal() {
  hide($('add-modal'));
  document.body.style.overflow = '';
  state.receiptFile = null;
}

function switchMethodTab(tab) {
  document.querySelectorAll('.method-tab').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === tab);
  });
  $('tab-scan').classList.toggle('hidden', tab !== 'scan');
  $('tab-manual').classList.toggle('hidden', tab !== 'manual');
  if (tab === 'manual') $('manual-amount').focus();
}

// ─── Receipt scan tab ────────────────────────────────────────
function resetScanTab() {
  hide($('receipt-preview'));
  show($('scan-placeholder'));
  hide($('ocr-results'));
  $('receipt-input').value = '';
  $('scan-amount').value = '';
  $('scan-merchant').value = '';
  $('scan-notes').value = '';
  $('save-scan-btn').disabled = false;
  state.receiptFile = null;
}

async function handleReceiptSelected(e) {
  const file = e.target.files[0];
  if (!file) return;
  state.receiptFile = file;

  // Show image preview
  const url = URL.createObjectURL(file);
  $('receipt-preview').src = url;
  show($('receipt-preview'));
  hide($('scan-placeholder'));

  // Show OCR section immediately
  show($('ocr-results'));
  $('ocr-status').textContent = 'Starting OCR…';
  $('ocr-status').className = 'ocr-status';
  $('save-scan-btn').disabled = true;

  try {
    const result = await processReceipt(file, ({ pct, status }) => {
      $('ocr-status').textContent = status;
    });

    if (result.amount) {
      $('scan-amount').value = result.amount.toFixed(2);
    }
    if (result.merchantName) {
      $('scan-merchant').value = result.merchantName;
      $('scan-category').value = guessCategory(result.merchantName);
    }

    $('ocr-status').textContent = result.amount
      ? '✓ Receipt read — please verify the details below'
      : '⚠️ Couldn\'t read the total — please enter it manually';
    $('ocr-status').className = result.amount ? 'ocr-status success' : 'ocr-status warning';

    // Scroll to form fields
    $('scan-amount').scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (!result.amount) $('scan-amount').focus();
  } catch (err) {
    $('ocr-status').textContent = '⚠️ OCR failed — please fill in the details manually';
    $('ocr-status').className = 'ocr-status warning';
    $('scan-amount').focus();
  }

  $('save-scan-btn').disabled = false;
}

async function handleSaveScan() {
  const amount    = parseFloat($('scan-amount').value);
  const merchant  = $('scan-merchant').value.trim();
  const category  = $('scan-category').value;
  const dateTime  = localInputToISO($('scan-date').value);
  const notes     = $('scan-notes').value.trim();

  if (!amount || amount <= 0)  { showToast('Enter a valid amount', 'error'); $('scan-amount').focus(); return; }
  if (!merchant)               { showToast('Enter merchant name', 'error'); $('scan-merchant').focus(); return; }

  $('save-scan-btn').disabled = true;
  $('save-scan-btn').textContent = 'Saving…';

  try {
    let receiptUrl = null;
    if (state.receiptFile) {
      receiptUrl = await uploadReceiptPhoto(state.receiptFile);
    }

    const saved = await insertExpense({ amount, merchantName: merchant, category, dateTime, receiptUrl, notes });
    state.expenses.unshift(saved);
    sortExpenses();
    renderExpenseList();
    renderMonthlyTotal();
    closeAddModal();
    showToast('Expense saved!', 'success');
    refreshMerchants();
  } catch (err) {
    console.error(err);
    showToast('Save failed: ' + err.message, 'error');
  } finally {
    $('save-scan-btn').disabled = false;
    $('save-scan-btn').textContent = 'Save Expense';
  }
}

// ─── Manual entry tab ────────────────────────────────────────
function resetManualForm() {
  $('manual-amount').value = '';
  $('manual-merchant').value = '';
  $('manual-notes').value = '';
  hide($('merchant-autocomplete'));
}

function handleMerchantInput() {
  const query = $('manual-merchant').value.trim().toLowerCase();
  if (!query) { hide($('merchant-autocomplete')); return; }

  const matches = state.merchants
    .filter(m => m.toLowerCase().includes(query))
    .slice(0, 6);

  if (!matches.length) { hide($('merchant-autocomplete')); return; }

  const dropdown = $('merchant-autocomplete');
  dropdown.innerHTML = matches.map(m =>
    `<div class="autocomplete-item">${escapeHtml(m)}</div>`
  ).join('');
  dropdown.querySelectorAll('.autocomplete-item').forEach(item => {
    item.addEventListener('mousedown', () => {
      $('manual-merchant').value = item.textContent;
      $('manual-category').value = guessCategory(item.textContent);
      hide(dropdown);
    });
  });
  show(dropdown);
}

async function handleSaveManual() {
  const amount   = parseFloat($('manual-amount').value);
  const merchant = $('manual-merchant').value.trim();
  const category = $('manual-category').value;
  const dateTime = localInputToISO($('manual-date').value);
  const notes    = $('manual-notes').value.trim();

  if (!amount || amount <= 0) { showToast('Enter a valid amount', 'error'); $('manual-amount').focus(); return; }
  if (!merchant)              { showToast('Enter merchant name', 'error'); $('manual-merchant').focus(); return; }

  $('save-manual-btn').disabled = true;
  $('save-manual-btn').textContent = 'Saving…';

  try {
    const saved = await insertExpense({ amount, merchantName: merchant, category, dateTime, notes });
    state.expenses.unshift(saved);
    sortExpenses();
    renderExpenseList();
    renderMonthlyTotal();
    closeAddModal();
    showToast('Expense saved!', 'success');
    refreshMerchants();
  } catch (err) {
    console.error(err);
    showToast('Save failed: ' + err.message, 'error');
  } finally {
    $('save-manual-btn').disabled = false;
    $('save-manual-btn').textContent = 'Save Expense';
  }
}

// ─── Detail modal ────────────────────────────────────────────
function openDetailModal(exp) {
  state.currentExpense = exp;

  const fmt = d => new Date(d).toLocaleString('default', {
    weekday: 'short', month: 'short', day: 'numeric',
    year: 'numeric', hour: 'numeric', minute: '2-digit',
  });

  $('detail-content').innerHTML = `
    ${exp.receipt_url ? `<div class="receipt-thumb-wrap"><img src="${exp.receipt_url}" class="receipt-thumb" alt="Receipt" onclick="openReceiptFullscreen(this.src)"></div>` : ''}
    <div class="form-group">
      <label>Amount</label>
      <div class="amount-input-wrapper">
        <span class="currency">$</span>
        <input type="number" id="detail-amount" step="0.01" min="0" value="${exp.amount}">
      </div>
    </div>
    <div class="form-group">
      <label>Merchant</label>
      <input type="text" id="detail-merchant" value="${escapeHtml(exp.merchant_name)}">
    </div>
    <div class="form-group">
      <label>Category</label>
      <select id="detail-category"></select>
    </div>
    <div class="form-group">
      <label>Date & Time</label>
      <input type="datetime-local" id="detail-date" value="${localDateTimeValue(new Date(exp.date_time))}">
    </div>
    <div class="form-group">
      <label>Notes</label>
      <input type="text" id="detail-notes" value="${escapeHtml(exp.notes || '')}" placeholder="Optional notes">
    </div>
    <button class="btn-primary" id="save-detail-btn">Save Changes</button>
  `;

  // Populate category select and set value
  const catSelect = $('detail-category');
  catSelect.innerHTML = CATEGORIES.map(c =>
    `<option value="${c.name}">${c.icon} ${c.name}</option>`
  ).join('');
  catSelect.value = exp.category || 'Other';

  // Re-attach save handler (fresh DOM)
  $('save-detail-btn').addEventListener('click', handleSaveDetail);

  show($('detail-modal'));
  document.body.style.overflow = 'hidden';
}

function closeDetailModal() {
  hide($('detail-modal'));
  document.body.style.overflow = '';
  state.currentExpense = null;
}

async function handleSaveDetail() {
  const id       = state.currentExpense.id;
  const amount   = parseFloat($('detail-amount').value);
  const merchant = $('detail-merchant').value.trim();
  const category = $('detail-category').value;
  const dateTime = localInputToISO($('detail-date').value);
  const notes    = $('detail-notes').value.trim();

  if (!amount || amount <= 0) { showToast('Enter a valid amount', 'error'); return; }
  if (!merchant)              { showToast('Enter merchant name', 'error'); return; }

  $('save-detail-btn').disabled = true;
  $('save-detail-btn').textContent = 'Saving…';

  try {
    const updated = await updateExpense(id, { amount, merchantName: merchant, category, dateTime, notes });
    const idx = state.expenses.findIndex(e => e.id === id);
    if (idx !== -1) state.expenses[idx] = updated;
    sortExpenses();
    renderExpenseList();
    renderMonthlyTotal();
    closeDetailModal();
    showToast('Expense updated!', 'success');
  } catch (err) {
    console.error(err);
    showToast('Update failed: ' + err.message, 'error');
  } finally {
    const btn = $('save-detail-btn');
    if (btn) { btn.disabled = false; btn.textContent = 'Save Changes'; }
  }
}

async function handleDeleteExpense() {
  if (!state.currentExpense) return;
  if (!confirm(`Delete expense at ${state.currentExpense.merchant_name}?`)) return;

  try {
    await deleteExpenseById(state.currentExpense.id);
    state.expenses = state.expenses.filter(e => e.id !== state.currentExpense.id);
    renderExpenseList();
    renderMonthlyTotal();
    closeDetailModal();
    showToast('Expense deleted', 'success');
  } catch (err) {
    showToast('Delete failed: ' + err.message, 'error');
  }
}

// ─── Receipt fullscreen ──────────────────────────────────────
function openReceiptFullscreen(src) {
  const overlay = document.createElement('div');
  overlay.className = 'fullscreen-overlay';
  overlay.innerHTML = `<img src="${src}" class="fullscreen-img" alt="Receipt"><button class="fullscreen-close">✕</button>`;
  overlay.addEventListener('click', () => overlay.remove());
  document.body.appendChild(overlay);
}

// ─── Utilities ───────────────────────────────────────────────
function sortExpenses() {
  state.expenses.sort((a, b) => new Date(b.date_time) - new Date(a.date_time));
}

async function refreshMerchants() {
  state.merchants = await fetchMerchantHistory().catch(() => state.merchants);
}

function localDateTimeValue(date) {
  const pad = n => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function localInputToISO(value) {
  // datetime-local value is "YYYY-MM-DDTHH:MM" — treat as local time
  if (!value) return new Date().toISOString();
  return new Date(value).toISOString();
}

function formatCurrency(amount) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);
}

function formatTime(date) {
  return date.toLocaleTimeString('default', { hour: 'numeric', minute: '2-digit' });
}

function dateLabel(date) {
  return date.toISOString().slice(0, 10);
}

function formatGroupDate(date) {
  return date.toLocaleDateString('default', { weekday: 'long', month: 'short', day: 'numeric' });
}

function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
            .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}

// ─── Toast notifications ─────────────────────────────────────
let toastTimer;
function showToast(message, type = 'info') {
  const toast = $('toast');
  toast.textContent = message;
  toast.className = `toast toast-${type}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.className = 'toast hidden', 3200);
}
