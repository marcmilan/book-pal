-- Expense Tracker Schema for Supabase
-- Run this in your Supabase SQL editor: https://supabase.com/dashboard → SQL Editor

-- ============================================================
-- 1. Expenses table
-- ============================================================
CREATE TABLE IF NOT EXISTS expenses (
  id            UUID          DEFAULT gen_random_uuid() PRIMARY KEY,
  amount        DECIMAL(10,2) NOT NULL,
  merchant_name TEXT          NOT NULL,
  category      TEXT,
  date_time     TIMESTAMPTZ   DEFAULT NOW() NOT NULL,
  receipt_url   TEXT,
  notes         TEXT,
  created_at    TIMESTAMPTZ   DEFAULT NOW() NOT NULL,
  updated_at    TIMESTAMPTZ   DEFAULT NOW() NOT NULL
);

-- Index for fast date-range queries
CREATE INDEX IF NOT EXISTS idx_expenses_date_time ON expenses (date_time DESC);
CREATE INDEX IF NOT EXISTS idx_expenses_merchant ON expenses (merchant_name);

-- ============================================================
-- 2. Auto-update updated_at on row changes
-- ============================================================
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER expenses_updated_at
  BEFORE UPDATE ON expenses
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ============================================================
-- 3. Row Level Security
-- For a single-user personal app you can leave this open.
-- To lock it down with Supabase Auth, uncomment the policies below.
-- ============================================================
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;

-- Option A – Open access (personal use, no login required)
CREATE POLICY "Allow all for personal use"
  ON expenses FOR ALL
  USING (true)
  WITH CHECK (true);

-- Option B – Authenticated-user-only access (requires Supabase Auth)
-- Uncomment these and remove Option A if you add auth later.
-- CREATE POLICY "Users can manage own expenses"
--   ON expenses FOR ALL
--   USING (auth.uid() IS NOT NULL)
--   WITH CHECK (auth.uid() IS NOT NULL);

-- ============================================================
-- 4. Storage bucket for receipt photos
-- ============================================================
-- Run this in Supabase Dashboard → Storage → New Bucket
-- OR paste this SQL:
INSERT INTO storage.buckets (id, name, public)
VALUES ('receipts', 'receipts', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Allow all receipt operations"
  ON storage.objects FOR ALL
  USING (bucket_id = 'receipts')
  WITH CHECK (bucket_id = 'receipts');
