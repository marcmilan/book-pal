// db.js — Supabase database and storage operations

let _supabase = null;

/**
 * Initialize (or re-initialize) the Supabase client from localStorage config.
 * Returns true if configured, false if credentials are missing.
 */
function initSupabase() {
  const url = localStorage.getItem('supabase_url') || '';
  const key = localStorage.getItem('supabase_anon_key') || '';
  if (!url || !key) return false;
  _supabase = window.supabase.createClient(url, key);
  return true;
}

function getClient() {
  if (!_supabase) throw new Error('Supabase not configured');
  return _supabase;
}

// ─── Expenses ───────────────────────────────────────────────

/**
 * Fetch expenses, newest first.
 * @param {number} limit
 * @param {number} offset
 */
async function fetchExpenses(limit = 100, offset = 0) {
  const { data, error } = await getClient()
    .from('expenses')
    .select('*')
    .order('date_time', { ascending: false })
    .range(offset, offset + limit - 1);
  if (error) throw error;
  return data;
}

/**
 * Fetch expenses within a given month (YYYY-MM).
 */
async function fetchExpensesForMonth(yearMonth) {
  const start = `${yearMonth}-01T00:00:00`;
  const [y, m] = yearMonth.split('-').map(Number);
  const endDate = new Date(y, m, 1); // first day of next month
  const end = endDate.toISOString().slice(0, 10) + 'T00:00:00';

  const { data, error } = await getClient()
    .from('expenses')
    .select('*')
    .gte('date_time', start)
    .lt('date_time', end)
    .order('date_time', { ascending: false });
  if (error) throw error;
  return data;
}

/**
 * Insert a new expense record.
 */
async function insertExpense({ amount, merchantName, category, dateTime, receiptUrl, notes }) {
  const { data, error } = await getClient()
    .from('expenses')
    .insert({
      amount,
      merchant_name: merchantName,
      category: category || null,
      date_time: dateTime || new Date().toISOString(),
      receipt_url: receiptUrl || null,
      notes: notes || null,
    })
    .select()
    .single();
  if (error) throw error;
  return data;
}

/**
 * Update an existing expense record.
 */
async function updateExpense(id, updates) {
  const mapped = {};
  if (updates.amount !== undefined)       mapped.amount       = updates.amount;
  if (updates.merchantName !== undefined) mapped.merchant_name = updates.merchantName;
  if (updates.category !== undefined)     mapped.category     = updates.category;
  if (updates.dateTime !== undefined)     mapped.date_time    = updates.dateTime;
  if (updates.notes !== undefined)        mapped.notes        = updates.notes;

  const { data, error } = await getClient()
    .from('expenses')
    .update(mapped)
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data;
}

/**
 * Delete an expense record.
 */
async function deleteExpenseById(id) {
  const { error } = await getClient()
    .from('expenses')
    .delete()
    .eq('id', id);
  if (error) throw error;
}

/**
 * Fetch distinct merchant names for autocomplete (sorted by recency).
 */
async function fetchMerchantHistory() {
  const { data, error } = await getClient()
    .from('expenses')
    .select('merchant_name, date_time')
    .order('date_time', { ascending: false })
    .limit(500);
  if (error) throw error;
  // Deduplicate, preserving first-seen (most recent) order
  const seen = new Set();
  return data
    .map(r => r.merchant_name)
    .filter(n => { if (seen.has(n)) return false; seen.add(n); return true; });
}

// ─── Storage (receipt photos) ────────────────────────────────

/**
 * Upload a receipt image to the "receipts" Supabase Storage bucket.
 * Returns the public URL, or null if the bucket is unavailable.
 */
async function uploadReceiptPhoto(file) {
  const ext = file.type === 'image/png' ? 'png' : 'jpg';
  const fileName = `${Date.now()}_${Math.random().toString(36).slice(2, 9)}.${ext}`;
  const { error: uploadError } = await getClient()
    .storage
    .from('receipts')
    .upload(fileName, file, { contentType: file.type, upsert: false });
  if (uploadError) {
    console.warn('Receipt upload failed (continuing without photo):', uploadError.message);
    return null;
  }
  const { data } = getClient().storage.from('receipts').getPublicUrl(fileName);
  return data.publicUrl;
}
