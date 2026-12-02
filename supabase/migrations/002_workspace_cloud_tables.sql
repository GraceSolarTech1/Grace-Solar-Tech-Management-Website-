-- ============================================================================
-- Grace Solar Tech — Cloud PostgreSQL Tables (public schema)
-- Run this once in Supabase Dashboard -> SQL Editor to mirror & store
-- all Workspace Data, Leads, Projects, Payments, Document Drafts & Files
-- directly inside Database Tables (visible in Table Editor & Schema Visualizer).
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.grace_workspace_state (
  id TEXT PRIMARY KEY DEFAULT 'main',
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  payload JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS public.grace_leads (
  id TEXT PRIMARY KEY,
  customer_name TEXT NOT NULL,
  phone_number TEXT NOT NULL DEFAULT '',
  branch TEXT NOT NULL,
  system_capacity_kw NUMERIC NOT NULL DEFAULT 0,
  quote_order_value NUMERIC NOT NULL DEFAULT 0,
  sales_stage TEXT NOT NULL,
  loan_status TEXT NOT NULL,
  lead_date TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  data JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS public.grace_projects (
  id TEXT PRIMARY KEY,
  lead_id TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  branch TEXT NOT NULL,
  system_capacity_kw NUMERIC NOT NULL DEFAULT 0,
  project_value NUMERIC NOT NULL DEFAULT 0,
  overall_progress NUMERIC NOT NULL DEFAULT 0,
  last_updated TEXT NOT NULL DEFAULT '',
  data JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS public.grace_payments (
  id TEXT PRIMARY KEY,
  lead_id TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  branch TEXT NOT NULL,
  project_value NUMERIC NOT NULL DEFAULT 0,
  funding_type TEXT NOT NULL,
  bank_coverage_pct NUMERIC NOT NULL DEFAULT 90,
  bank_processing_status TEXT NOT NULL DEFAULT 'Not Submitted',
  last_updated TEXT NOT NULL DEFAULT '',
  data JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS public.grace_document_drafts (
  key TEXT PRIMARY KEY,
  doc_type TEXT NOT NULL,
  account_id TEXT NOT NULL,
  draft JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.grace_cloud_files (
  path TEXT PRIMARY KEY,
  folder TEXT NOT NULL,
  filename TEXT NOT NULL,
  content_type TEXT NOT NULL,
  size_bytes BIGINT NOT NULL DEFAULT 0,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable Row Level Security (only server-side secret/service_role accesses these tables)
ALTER TABLE public.grace_workspace_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grace_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grace_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grace_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grace_document_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grace_cloud_files ENABLE ROW LEVEL SECURITY;

-- Grant table permissions to server-side service_role (secret key) and lock down browser roles
REVOKE ALL ON TABLE
  public.grace_workspace_state,
  public.grace_leads,
  public.grace_projects,
  public.grace_payments,
  public.grace_document_drafts,
  public.grace_cloud_files
FROM anon, authenticated;

GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL ON TABLE
  public.grace_workspace_state,
  public.grace_leads,
  public.grace_projects,
  public.grace_payments,
  public.grace_document_drafts,
  public.grace_cloud_files
TO service_role;
