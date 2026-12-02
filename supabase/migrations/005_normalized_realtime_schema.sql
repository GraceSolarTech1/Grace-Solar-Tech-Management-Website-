-- ============================================================================
-- Grace Solar Tech — Migration 005: Normalized Relational Schema, Foreign Keys,
-- BOM / Follow-up / Payment Receipt Tables, Indexes, Triggers & Realtime Pulse
-- Safe & additive: preserves all existing rows and columns.
-- Run once in Supabase Dashboard -> SQL Editor.
-- ============================================================================

-- 1. Extend grace_leads with complete Lead Management & detail modal columns
ALTER TABLE public.grace_leads
  ADD COLUMN IF NOT EXISTS customer_id TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS customer_gstin TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS invoice_number TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS referrer_phone TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS sales_owner_id TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS current_name_on_electricity_meter TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS meter_name_change_status TEXT NOT NULL DEFAULT 'Not reviewed',
  ADD COLUMN IF NOT EXISTS installation_status TEXT NOT NULL DEFAULT 'Not scheduled',
  ADD COLUMN IF NOT EXISTS civil_work_status TEXT NOT NULL DEFAULT 'Not required',
  ADD COLUMN IF NOT EXISTS net_meter_status TEXT NOT NULL DEFAULT 'Not scheduled',
  ADD COLUMN IF NOT EXISTS subsidy_status TEXT NOT NULL DEFAULT 'Pending',
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- 2. Normalized Lead Follow-up History table
CREATE TABLE IF NOT EXISTS public.grace_lead_followups (
  id TEXT PRIMARY KEY,
  lead_id TEXT NOT NULL REFERENCES public.grace_leads(id) ON DELETE CASCADE,
  branch TEXT NOT NULL DEFAULT '',
  follow_up_date TEXT NOT NULL DEFAULT '',
  by_employee_id TEXT NOT NULL DEFAULT '',
  by_employee_name TEXT NOT NULL DEFAULT '',
  channel TEXT NOT NULL DEFAULT 'Phone',
  summary TEXT NOT NULL DEFAULT '',
  next_follow_up_date TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Extend grace_projects with execution metadata
ALTER TABLE public.grace_projects
  ADD COLUMN IF NOT EXISTS assigned_employee_id TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS expected_completion_date TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS internal_notes TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS pending_tasks JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_grace_projects_lead_id'
  ) THEN
    ALTER TABLE public.grace_projects
      ADD CONSTRAINT fk_grace_projects_lead_id
      FOREIGN KEY (lead_id) REFERENCES public.grace_leads(id) ON DELETE CASCADE NOT VALID;
    BEGIN
      ALTER TABLE public.grace_projects VALIDATE CONSTRAINT fk_grace_projects_lead_id;
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'Skipped strict validation of existing grace_projects.lead_id rows';
    END;
  END IF;
END $$;

-- 4. Normalized BOM Header & BOM Line Items tables
CREATE TABLE IF NOT EXISTS public.grace_boms (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL UNIQUE REFERENCES public.grace_projects(id) ON DELETE CASCADE,
  lead_id TEXT NOT NULL REFERENCES public.grace_leads(id) ON DELETE CASCADE,
  customer_name TEXT NOT NULL DEFAULT '',
  branch TEXT NOT NULL DEFAULT '',
  customer_type TEXT NOT NULL DEFAULT 'Residential',
  lock_total_budget BOOLEAN NOT NULL DEFAULT false,
  locked_total_budget_inr NUMERIC NOT NULL DEFAULT 0,
  bank_coverage_pct NUMERIC NOT NULL DEFAULT 90,
  insurance_borne_by TEXT NOT NULL DEFAULT 'Company',
  tariff_inr_per_unit NUMERIC NOT NULL DEFAULT 10,
  total_watts NUMERIC NOT NULL DEFAULT 0,
  base_cost_inr NUMERIC NOT NULL DEFAULT 0,
  total_gst_inr NUMERIC NOT NULL DEFAULT 0,
  insurance_inr NUMERIC NOT NULL DEFAULT 0,
  grand_total_inr NUMERIC NOT NULL DEFAULT 0,
  items_count INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.grace_bom_items (
  id TEXT PRIMARY KEY,
  bom_id TEXT NOT NULL REFERENCES public.grace_boms(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES public.grace_projects(id) ON DELETE CASCADE,
  lead_id TEXT NOT NULL REFERENCES public.grace_leads(id) ON DELETE CASCADE,
  branch TEXT NOT NULL DEFAULT '',
  line_order INTEGER NOT NULL DEFAULT 0,
  item_key TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL,
  item_name TEXT NOT NULL,
  brand TEXT NOT NULL DEFAULT '',
  spec TEXT NOT NULL DEFAULT '',
  dimension TEXT NOT NULL DEFAULT '',
  qty NUMERIC NOT NULL DEFAULT 1,
  wattage_per_unit NUMERIC NOT NULL DEFAULT 0,
  unit_price NUMERIC NOT NULL DEFAULT 0,
  line_total NUMERIC NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Extend grace_payments & add normalized grace_payment_receipts table
ALTER TABLE public.grace_payments
  ADD COLUMN IF NOT EXISTS base_cost NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS gst_bank_amount NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS gst_individual_amount NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS gst_total_amount NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS insurance_amount NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS insurance_borne_by TEXT NOT NULL DEFAULT 'Company',
  ADD COLUMN IF NOT EXISTS tracking_configured BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS document_notes TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_grace_payments_lead_id'
  ) THEN
    ALTER TABLE public.grace_payments
      ADD CONSTRAINT fk_grace_payments_lead_id
      FOREIGN KEY (lead_id) REFERENCES public.grace_leads(id) ON DELETE CASCADE NOT VALID;
    BEGIN
      ALTER TABLE public.grace_payments VALIDATE CONSTRAINT fk_grace_payments_lead_id;
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'Skipped strict validation of existing grace_payments.lead_id rows';
    END;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.grace_payment_receipts (
  id TEXT PRIMARY KEY,
  payment_id TEXT NOT NULL REFERENCES public.grace_payments(id) ON DELETE CASCADE,
  lead_id TEXT NOT NULL REFERENCES public.grace_leads(id) ON DELETE CASCADE,
  branch TEXT NOT NULL DEFAULT '',
  customer_name TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL,
  amount_received NUMERIC NOT NULL DEFAULT 0,
  date_received TEXT NOT NULL DEFAULT '',
  payment_reference TEXT NOT NULL DEFAULT '',
  payment_notes TEXT NOT NULL DEFAULT '',
  recorded_by TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Extend Inventory, Employees & Marketing tables + add Settings/Logs/Backups/Notifications
ALTER TABLE public.grace_inventory_balances
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE public.grace_stock_movements
  ADD COLUMN IF NOT EXISTS notes TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS operator_id TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE public.grace_stock_counts
  ADD COLUMN IF NOT EXISTS notes TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_grace_inv_bal_item_id') THEN
    ALTER TABLE public.grace_inventory_balances
      ADD CONSTRAINT fk_grace_inv_bal_item_id
      FOREIGN KEY (item_id) REFERENCES public.grace_inventory_items(id) ON DELETE CASCADE NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_grace_stock_mov_item_id') THEN
    ALTER TABLE public.grace_stock_movements
      ADD CONSTRAINT fk_grace_stock_mov_item_id
      FOREIGN KEY (item_id) REFERENCES public.grace_inventory_items(id) ON DELETE CASCADE NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_grace_stock_cnt_item_id') THEN
    ALTER TABLE public.grace_stock_counts
      ADD CONSTRAINT fk_grace_stock_cnt_item_id
      FOREIGN KEY (item_id) REFERENCES public.grace_inventory_items(id) ON DELETE CASCADE NOT VALID;
  END IF;
END $$;

ALTER TABLE public.grace_employees
  ADD COLUMN IF NOT EXISTS joining_date TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS avatar_initials TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS responsibilities JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE public.grace_marketing_spends
  ADD COLUMN IF NOT EXISTS notes TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE TABLE IF NOT EXISTS public.grace_workspace_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.grace_activity_logs (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL DEFAULT '',
  employee_name TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL DEFAULT '',
  module TEXT NOT NULL DEFAULT '',
  record_id TEXT NOT NULL DEFAULT '',
  record_label TEXT NOT NULL DEFAULT '',
  branch TEXT NOT NULL DEFAULT '',
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.grace_backups (
  id TEXT PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by TEXT NOT NULL DEFAULT '',
  scope TEXT NOT NULL DEFAULT '',
  record_count INTEGER NOT NULL DEFAULT 0,
  size_label TEXT NOT NULL DEFAULT '',
  mode TEXT NOT NULL DEFAULT 'Cloud Backup',
  notes TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS public.grace_notifications (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL DEFAULT '',
  severity TEXT NOT NULL DEFAULT 'info',
  branch TEXT NOT NULL DEFAULT 'All Branches',
  module TEXT NOT NULL DEFAULT 'home',
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  read BOOLEAN NOT NULL DEFAULT false
);

-- 7. Extend Document Drafts & Cloud Files with relational identifiers
ALTER TABLE public.grace_document_drafts
  ADD COLUMN IF NOT EXISTS lead_id TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS payment_id TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;

ALTER TABLE public.grace_cloud_files
  ADD COLUMN IF NOT EXISTS lead_id TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS payment_id TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS uploaded_by TEXT NOT NULL DEFAULT '';

-- 8. Lightweight Non-PII Realtime Sync Pulse Table
-- Contains ONLY revision/entity/branch signal (ZERO customer or financial PII)
CREATE TABLE IF NOT EXISTS public.grace_sync_events (
  id TEXT PRIMARY KEY DEFAULT 'global',
  revision BIGINT NOT NULL DEFAULT 1,
  entity_type TEXT NOT NULL DEFAULT 'workspace',
  entity_id TEXT NOT NULL DEFAULT '',
  branch TEXT NOT NULL DEFAULT 'All Branches',
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.grace_sync_events (id, revision, entity_type, branch)
VALUES ('global', 1, 'workspace', 'All Branches')
ON CONFLICT (id) DO NOTHING;

-- 9. Performance Indexes
CREATE INDEX IF NOT EXISTS idx_grace_leads_branch ON public.grace_leads (branch);
CREATE INDEX IF NOT EXISTS idx_grace_leads_stage ON public.grace_leads (sales_stage);
CREATE INDEX IF NOT EXISTS idx_grace_leads_referred_by ON public.grace_leads (referred_by);
CREATE INDEX IF NOT EXISTS idx_grace_lead_followups_lead ON public.grace_lead_followups (lead_id);
CREATE INDEX IF NOT EXISTS idx_grace_projects_lead ON public.grace_projects (lead_id);
CREATE INDEX IF NOT EXISTS idx_grace_projects_branch ON public.grace_projects (branch);
CREATE INDEX IF NOT EXISTS idx_grace_boms_lead ON public.grace_boms (lead_id);
CREATE INDEX IF NOT EXISTS idx_grace_bom_items_bom ON public.grace_bom_items (bom_id, line_order);
CREATE INDEX IF NOT EXISTS idx_grace_bom_items_project ON public.grace_bom_items (project_id);
CREATE INDEX IF NOT EXISTS idx_grace_payments_lead ON public.grace_payments (lead_id);
CREATE INDEX IF NOT EXISTS idx_grace_payments_branch ON public.grace_payments (branch);
CREATE INDEX IF NOT EXISTS idx_grace_payment_receipts_pay ON public.grace_payment_receipts (payment_id);
CREATE INDEX IF NOT EXISTS idx_grace_payment_receipts_lead ON public.grace_payment_receipts (lead_id);
CREATE INDEX IF NOT EXISTS idx_grace_doc_drafts_type ON public.grace_document_drafts (doc_type, branch);
CREATE INDEX IF NOT EXISTS idx_grace_doc_drafts_account ON public.grace_document_drafts (account_id);
CREATE INDEX IF NOT EXISTS idx_grace_cloud_files_folder ON public.grace_cloud_files (folder, branch);
CREATE INDEX IF NOT EXISTS idx_grace_cloud_files_uploaded ON public.grace_cloud_files (uploaded_at DESC);
CREATE INDEX IF NOT EXISTS idx_grace_inv_bal_item ON public.grace_inventory_balances (item_id, branch);
CREATE INDEX IF NOT EXISTS idx_grace_stock_mov_item ON public.grace_stock_movements (item_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_grace_activity_logs_ts ON public.grace_activity_logs (timestamp DESC);

-- 10. Automatic updated_at Trigger Function
CREATE OR REPLACE FUNCTION public.grace_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'grace_leads',
    'grace_projects',
    'grace_boms',
    'grace_bom_items',
    'grace_payments',
    'grace_inventory_balances',
    'grace_employees',
    'grace_marketing_spends',
    'grace_workspace_settings',
    'grace_document_drafts',
    'grace_sync_events'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_set_updated_at ON public.%I;', tbl);
    EXECUTE format(
      'CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.grace_set_updated_at();',
      tbl
    );
  END LOOP;
END $$;

-- 11. Row Level Security & Permissions
ALTER TABLE public.grace_lead_followups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grace_boms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grace_bom_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grace_payment_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grace_workspace_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grace_activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grace_backups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grace_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grace_sync_events ENABLE ROW LEVEL SECURITY;

-- Strict lock-down on all sensitive business tables (server-side service_role only)
REVOKE ALL ON TABLE
  public.grace_lead_followups,
  public.grace_boms,
  public.grace_bom_items,
  public.grace_payment_receipts,
  public.grace_workspace_settings,
  public.grace_activity_logs,
  public.grace_backups,
  public.grace_notifications
FROM anon, authenticated;

GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL ON TABLE
  public.grace_lead_followups,
  public.grace_boms,
  public.grace_bom_items,
  public.grace_payment_receipts,
  public.grace_workspace_settings,
  public.grace_activity_logs,
  public.grace_backups,
  public.grace_notifications,
  public.grace_sync_events
TO service_role;

-- Allow read-only Realtime pulse subscriptions on non-PII grace_sync_events
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.grace_sync_events FROM anon, authenticated;
GRANT SELECT ON TABLE public.grace_sync_events TO anon, authenticated;

DROP POLICY IF EXISTS "Allow realtime sync pulse read" ON public.grace_sync_events;
CREATE POLICY "Allow realtime sync pulse read"
  ON public.grace_sync_events
  FOR SELECT
  TO anon, authenticated
  USING (true);

-- 12. Add grace_sync_events to supabase_realtime publication
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'grace_sync_events'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.grace_sync_events;
    END IF;
  END IF;
END $$;
