# Grace Solar Tech — Sales, Project, Payments, Inventory & Cloud Portal

Centralized multi-branch solar business management application built with **Next.js 15**, **React 19**, **Tailwind CSS v4**, and **Supabase (PostgreSQL + Storage + Realtime)**.

## Core Modules

- **Home Dashboard:** Executive and branch-scoped KPIs, sales funnel, milestone summaries, and branch comparison.
- **Leads Management & 360° Lead View:** Pipeline tracking, follow-up timeline, notes, CSV import/export, and cascade-synced project/payment creation.
- **Project Management & BOM Costing:** Categorized Bill of Materials (Panels, Inverter, DC/AC DB, Mounting Structure, Earthing, Lightning Arrester, Cables, Civil Work), blended GST calculator (5% Bank Loan / 18% Individual), and 5 execution milestones.
- **Payments Management & Document Builders:** Customer/bank tranche receipts ledger, 90/10 payment rules, Quotation (3-page A4), Tax Invoice (Admin-edited), and PM Surya Ghar / APEPDCL Annexures (A1, A2, A3) with live preview, DOCX, and PDF export.
- **Inventory & Employee Management (Admin):** Multi-location stock tracking (`POTHUNURU (HOME)` & `ELURU (OFFICE)`), transfers, physical stock counts, staff directory, and performance metrics.
- **Data & Backup Center:** Compiled customer document books, Excel (`.xlsx`) registers, and Supabase Cloud document archive (`grace-solar-cloud`).

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Create `.env.local` from `.env.example` and configure your Supabase and password environment variables:
   ```bash
   cp .env.example .env.local
   ```
3. Run the Supabase SQL migrations in **Supabase Dashboard -> SQL Editor** in numerical order:
   - `supabase/migrations/002_workspace_cloud_tables.sql`
   - `supabase/migrations/003_inventory_employees_marketing_tables.sql`
   - `supabase/migrations/004_full_table_columns.sql`
   - `supabase/migrations/005_normalized_realtime_schema.sql`
4. Verify types, tests, and production build:
   ```bash
   npm run typecheck
   npm test
   npm run build
   ```
5. Start locally:
   ```bash
   npm run dev
   ```

## Deploying to Vercel

1. Import this GitHub repository into **Vercel**.
2. Framework Preset: **Next.js** (Build Command: `npm run build`, Output Directory: `.next`).
3. Add all environment variables from `.env.example` in **Vercel -> Project Settings -> Environment Variables**:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `AUTH_SESSION_SECRET`
   - `ADMIN_PASSWORD`
   - `OPERATOR_ELURU_PASSWORD`
   - `OPERATOR_CHINTALAPUDI_PASSWORD`
   - `OPERATOR_JANGAREDDYGUDEM_PASSWORD`
   - `OPERATOR_B2B_PASSWORD`
4. Deploy! All cloud workspace reads/writes, document drafts, PDF/DOCX/XLSX archives, and Supabase Realtime cross-browser updates work seamlessly across Vercel Serverless Functions.
