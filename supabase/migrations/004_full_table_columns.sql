-- ============================================================================
-- Grace Solar Tech — Full Table Columns (Matches All Data & Backup Registers)
-- Run once in Supabase Dashboard -> SQL Editor so every Table Editor view
-- displays all columns (Service No, Panel Brand, Milestones, 90/10 Payment
-- Shares, Home/Office Inventory Balances, Draft Doc Details, and PDF Links).
-- ============================================================================

-- 1. Leads Register full columns
ALTER TABLE public.grace_leads
  ADD COLUMN IF NOT EXISTS email TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS address TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS service_number TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS panel_brand TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS lead_source TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS referred_by TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS lead_owner TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS next_follow_up TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS notes TEXT NOT NULL DEFAULT '';

-- 2. Projects Register full columns
ALTER TABLE public.grace_projects
  ADD COLUMN IF NOT EXISTS phone TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS start_date TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS manager TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS meter_name_change TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS civil_work TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS installation TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS net_meter TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS subsidy TEXT NOT NULL DEFAULT '';

-- 3. Payments Register full columns
ALTER TABLE public.grace_payments
  ADD COLUMN IF NOT EXISTS phone TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS lead_date TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS capacity_kw NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS bank_share_inr NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS customer_share_inr NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS customer_paid_inr NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS customer_pending_inr NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS bank_released_inr NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS bank_pending_inr NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS bank_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS bank_branch TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS bank_release_plan TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS invoice_submitted_on TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS site_photos_submitted_on TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS receipts_count INTEGER NOT NULL DEFAULT 0;

-- 4. Inventory Items + Home / Office Balances columns
ALTER TABLE public.grace_inventory_items
  ADD COLUMN IF NOT EXISTS pothunuru_home_qty NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS eluru_office_qty NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS total_on_hand NUMERIC NOT NULL DEFAULT 0;

-- 5. Quotations, Invoices & Annexures Drafts metadata columns
ALTER TABLE public.grace_document_drafts
  ADD COLUMN IF NOT EXISTS customer_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS branch TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS document_number TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS system_capacity_kw NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS total_amount_inr NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS updated_by TEXT NOT NULL DEFAULT '';

-- 6. Cloud Files metadata columns
ALTER TABLE public.grace_cloud_files
  ADD COLUMN IF NOT EXISTS doc_type TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS branch TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS view_path TEXT NOT NULL DEFAULT '';
