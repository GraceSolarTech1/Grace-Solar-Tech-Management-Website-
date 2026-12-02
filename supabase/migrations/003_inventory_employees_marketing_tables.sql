-- ============================================================================
-- Grace Solar Tech — Inventory, Employees & Marketing SQL Tables
-- Run this once in Supabase Dashboard -> SQL Editor to display Inventory,
-- Stock Movements, Stock Counts, Employees, and Marketing Spends directly in
-- Supabase Table Editor & Schema Visualizer alongside Leads/Projects/Payments.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.grace_inventory_items (
  id TEXT PRIMARY KEY,
  sku TEXT NOT NULL,
  category TEXT NOT NULL,
  brand TEXT NOT NULL,
  model_spec TEXT NOT NULL,
  unit TEXT NOT NULL,
  reorder_level NUMERIC NOT NULL DEFAULT 0,
  data JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS public.grace_inventory_balances (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL,
  branch TEXT NOT NULL,
  on_hand NUMERIC NOT NULL DEFAULT 0,
  reserved NUMERIC NOT NULL DEFAULT 0,
  last_movement_at TEXT NOT NULL DEFAULT '',
  last_updated_by TEXT NOT NULL DEFAULT '',
  data JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS public.grace_stock_movements (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL,
  item_label TEXT NOT NULL,
  branch TEXT NOT NULL,
  movement_type TEXT NOT NULL,
  quantity NUMERIC NOT NULL DEFAULT 0,
  balance_after NUMERIC NOT NULL DEFAULT 0,
  source TEXT NOT NULL,
  reference_label TEXT NOT NULL DEFAULT '',
  operator_name TEXT NOT NULL DEFAULT '',
  timestamp TEXT NOT NULL DEFAULT '',
  data JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS public.grace_stock_counts (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  branch TEXT NOT NULL,
  item_id TEXT NOT NULL,
  item_label TEXT NOT NULL,
  system_qty NUMERIC NOT NULL DEFAULT 0,
  counted_qty NUMERIC NOT NULL DEFAULT 0,
  variance NUMERIC NOT NULL DEFAULT 0,
  counted_by TEXT NOT NULL DEFAULT '',
  data JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS public.grace_employees (
  id TEXT PRIMARY KEY,
  employee_code TEXT NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  designation TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL,
  assigned_branch TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Active',
  data JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS public.grace_marketing_spends (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  source TEXT NOT NULL,
  campaign_name TEXT NOT NULL DEFAULT '',
  amount NUMERIC NOT NULL DEFAULT 0,
  branch TEXT NOT NULL,
  created_by TEXT NOT NULL DEFAULT '',
  data JSONB NOT NULL
);

-- Enable Row Level Security and restrict direct browser access
ALTER TABLE public.grace_inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grace_inventory_balances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grace_stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grace_stock_counts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grace_employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grace_marketing_spends ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE
  public.grace_inventory_items,
  public.grace_inventory_balances,
  public.grace_stock_movements,
  public.grace_stock_counts,
  public.grace_employees,
  public.grace_marketing_spends
FROM anon, authenticated;

GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL ON TABLE
  public.grace_inventory_items,
  public.grace_inventory_balances,
  public.grace_stock_movements,
  public.grace_stock_counts,
  public.grace_employees,
  public.grace_marketing_spends
TO service_role;
