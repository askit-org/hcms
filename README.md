# HCMS — Hospital & Clinic Management System

**by Askit Studio** · Run your whole clinic — OPD queue, patient records, prescriptions, inpatient (IPD) care, billing and analytics — from one secure, installable web app that works on desktop, tablet and phone.

> Built for doctors and small-to-mid-size hospitals in India, with privacy and security controls designed around HIPAA, GDPR and India's DPDP Act from day one.

---

## Why clinics choose HCMS

- **Fast OPD flow** — token queue → consultation → prescription → bill in a few clicks.
- **Everything about a patient in one place** — visits, vitals, prescriptions, inpatient stays, bills and dues.
- **Works like an app** — install it on any device (PWA), with an offline fallback screen.
- **Your team, your rules** — role-based access for doctors, receptionists and custom roles.
- **Security you can show your patients** — two-factor sign-in, an audit trail of every record access, and patient data export / erasure built in.

---

## Features

### OPD & appointments
- Live **token queue** per chamber with priority handling (emergency patients jump the line), call-next, reorder and status tracking.
- Live queue summary on the dashboard.
- Visit categories with colour-coded badges and filtering.

### Patient records
- Patient registration with guardian / relation, ABHA number, occupation and **permanent conditions** (e.g. hypertension, diabetes).
- Full visit history, latest-activity sorting and fast search.
- **Recently deleted** with one-click restore (soft delete).

### Consultations & prescriptions
- Vitals (BP, pulse, temperature, SpO₂), chief complaints picker, diagnosis.
- Prescription writing with a **medicine inventory**, dose selector and default dosing.
- Medication instructions in **English, Hindi and Marathi**.
- Reusable **prescription templates** and custom dropdown options.
- **Voice input** for faster note-taking.
- Print-ready prescriptions on your clinic letterhead; PDF generation.
- **Follow-up tracker** for today's and upcoming follow-ups.

### Inpatient (IPD)
- Admissions with admission numbers, room/bed assignment from configurable IPD rooms.
- **Day logs** including doctor rounds, bed transfers, payments on account.
- Discharge with cumulative charges, patient journey view and printable discharge summary.

### Billing & payments
- Bills per visit with consultation fee, line items, discounts and partial payments.
- Multi-day (IPD) bills, payment recording, **pending dues** per patient.
- **UPI QR code** on bills; share statements over **WhatsApp**.

### Analytics & reports
- Visual analytics board with interactive bar and donut charts.
- Drill-down tables by category, period and revenue.

### Team & administration
- Staff onboarding by secure invite link (no passwords sent by email).
- **Role-based access control**: per-module read / create / update / delete for Patients, Visits, Queue, Billing, IPD, Medicines, Templates, Follow-ups, Reports, Settings and Staff.
- Built-in Super Admin (doctor/owner) and Receptionist roles, plus unlimited custom roles.
- Clinic settings: letterhead, registration number, billing rates, UPI details, IPD rooms.
- Bulk medicine import from Excel.

### Subscriptions
- Free trial and premium plans with Razorpay checkout (server-verified payments, webhook support).

### Platform console (for the HCMS operator)
- Organizations, subscriptions, transactions, announcements and incident alerts.
- Live activity pulse (anonymized — no patient details).
- **Audited support sessions**: time-limited (2 h), reason required, every action attributed to the operator.

---

## Security & privacy

| Area | What HCMS does |
|---|---|
| **Sign-in** | Bcrypt-hashed passwords (cost 12), minimum length policy, generic error messages (no account enumeration), rate limiting. |
| **Two-factor sign-in (MFA)** | Optional TOTP with any authenticator app (Google/Microsoft Authenticator, Authy, 1Password). Secrets encrypted with AES-256-GCM; one-time recovery codes; replay protection. |
| **Account lockout** | 5 failed attempts → 15-minute lock; lifted by a password reset. |
| **Sessions** | HttpOnly, `SameSite=Strict`, `Secure` cookies; tokens revoked server-side on logout; 30-minute idle sign-out; all sessions revoked on password or role changes. |
| **CSRF** | Cookie-authenticated writes are only accepted from your own frontend origin. |
| **Clinic isolation** | Every query is scoped to the clinic; cross-clinic references are rejected. |
| **Least privilege** | Every API route checks the caller's role permissions on the server, not just in the UI. |
| **Audit trail** | Every view or change of patient, visit, IPD, billing and queue data is logged (who, what, when, outcome) in an **append-only** table protected by a database trigger. Clinic admins can review it under *Staff → Patient Data Access Log*. |
| **Operator audit** | Platform actions are logged; audit records cannot be pruned before 6 years. |
| **Encryption in transit** | HTTPS with HSTS; database TLS with certificate verification. |
| **Logging hygiene** | No request bodies, patient values or credentials in server logs. |
| **Browser hardening** | Content-Security-Policy, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy; service worker never caches patient data; local data wiped on logout. |
| **Payments** | Server-side pricing, signature verification with constant-time comparison, idempotent webhooks. |

## Compliance support

HCMS provides the technical controls clinics need to meet their obligations. Compliance also depends on how each clinic and the hosting operator run the service (contracts, policies, training), so HCMS is **compliance-ready, not a certification**.

| Requirement | HCMS feature |
|---|---|
| HIPAA §164.312(a) Access control | Unique user accounts, role-based permissions, automatic idle sign-out, MFA |
| HIPAA §164.312(b) Audit controls | Append-only patient data access log; 6-year operator audit retention |
| HIPAA §164.312(c) Integrity | Database-enforced immutability of audit records |
| HIPAA §164.312(d) Authentication | Password + optional TOTP second factor, lockout |
| HIPAA §164.312(e) Transmission security | HTTPS/HSTS, verified database TLS |
| GDPR Art. 15 & 20 / DPDP right to information | One-click **patient data export** (JSON) |
| GDPR Art. 17 / DPDP right to erasure | **Permanent erasure** of identifying data, keeping de-identified medical records |
| GDPR Art. 16 Rectification | Editable patient records |
| GDPR Art. 25 & 32 Security by design | All controls above; data minimisation in logs and browser storage |
| Transparency | In-app privacy notice; voice-dictation disclosure |

**Operator checklist before go-live** (outside the codebase): Business Associate Agreements / Data Processing Agreements with clinics and sub-processors, a published privacy policy (template at `/privacy`), risk assessment / DPIA, breach-response procedure, staff training.

---

## Technology

- **Frontend:** Next.js 16 (App Router), React 19, TanStack Query, Zustand, Chart.js, Framer Motion, PWA service worker.
- **Backend:** NestJS 11, TypeORM, PostgreSQL, JWT (HS256), Helmet, throttling, Swagger (non-production).
- **Integrations:** Razorpay, SMTP email, Infisical secrets management.

Backend repository: `HCMS-BE` (see its README for API setup and environment variables).

## Getting started (frontend)

```bash
npm install
```

```bash
NEXT_PUBLIC_API_URL=http://localhost:3009/api npm run dev
```

Open http://localhost:3000. A production build requires `NEXT_PUBLIC_API_URL` to be set to the backend's absolute URL.

```bash
npm run build
```

---

© Askit Studio. All rights reserved.
