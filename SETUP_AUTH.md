# Grace Solar Tech — Authentication & Security Architecture

This application uses **Email + Password credential authentication** backed by HMAC-SHA256 signed `HttpOnly` session cookies (`gst_auth_session`).

Business modules (`/home`, `/leads`, `/projects`, `/payments`, `/inventory`, `/marketing`, `/employees`, `/data-backup`) and all `/api/cloud/*` routes are protected by Edge Middleware (`middleware.ts`) and server-side session verification (`lib/auth/session.ts`).

---

## 1. Environment Variables

Copy `.env.example` to `.env.local` (and set these exact variables in **Vercel -> Project Settings -> Environment Variables**):

- `NEXT_PUBLIC_SUPABASE_URL`: Your Supabase project URL.
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`: Your Supabase publishable/anon key (used client-side only for non-PII `grace_sync_events` Realtime notifications).
- `SUPABASE_SERVICE_ROLE_KEY`: Server-only Supabase Secret / Service Role key (used exclusively inside Next.js API routes).
- `AUTH_SESSION_SECRET`: Random 64-character secret for HMAC-SHA256 session cookie signing (`openssl rand -hex 32`).
- `ADMIN_PASSWORD`: Password for Super Admin accounts.
- `OPERATOR_ELURU_PASSWORD`: Password for Eluru branch operator.
- `OPERATOR_CHINTALAPUDI_PASSWORD`: Password for Chintalapudi branch operator.
- `OPERATOR_JANGAREDDYGUDEM_PASSWORD`: Password for Jangareddygudem branch operator.
- `OPERATOR_B2B_PASSWORD`: Password for B2B branch operator.

---

## 2. Authorized Accounts & Branch Scoping

Configured in `lib/auth/accounts.ts`:

- **Super Admin (`All Branches`):** `gracehomeneeds@gmail.com`, `gracesolartechma@gmail.com`
- **Branch Operators:**
  - Eluru: `gracesolartechtl@gmail.com`
  - Chintalapudi: `gracesolartechctp@gmail.com`
  - Jangareddygudem: `gracesolartechjrg@gmail.com`
  - B2B: `rishwinmarketing@gmail.com`

Server-side enforcement (`scopeWorkspaceForActor`, `verifyDraftBranchAccess`, `downloadCloudDocumentFile`) restricts each operator to their own branch's leads, projects, payments, drafts, and archived PDFs while blocking Admin-only operations (Tax Invoice draft edits, Inventory, Employees, Payment Rules) with `403`.
