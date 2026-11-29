# HCMS Frontend Cleanup Plan

Status: **plan only**. No source file has been changed. Prepared 2026-11-28 against branch `dev` (HEAD `748651d` plus the uncommitted security work).

Scope: `app/`, `components/`, `lib/`, `public/`, `package.json`, `app/globals.css`. Each frontend API call was checked against the NestJS controllers in `../HCMS-BE/src/**/**.controller.ts` (global prefix `/api`).

Method: an item is called unused only after grepping `app components lib public` plus the config files for its name, default export, file path and string/dynamic references. Anything that is not certain is marked **verify** instead of **delete**.

Legend: Risk = risk of making the change (low/med/high). Action = delete / fix / merge / keep / verify. IDs: **D** dead code, **N** non-functional UI, **A** unused assets/CSS, **L** loopholes (functional/security gaps), **M** duplication/merge, **P** package.json.

Next.js 16 notes (from `node_modules/next/dist/docs/`): Middleware is now called **Proxy** (`proxy.ts`, see `01-app/01-getting-started/16-proxy.md`). The docs say it is only for optimistic checks, not for authorization. `useSearchParams` is the supported way to read the query string in client components. The app has no `error.tsx` / `not-found.tsx` / `loading.tsx` in any segment.

---

## 1. Summary table

### 1.1 Dead code (D)

| ID | Item | File:line | Evidence | Risk | Action |
|---|---|---|---|---|---|
| D1 | OPD queue "contract" spec (types + `QUEUE_API_ENDPOINTS`) | `lib/api/queue-contract.ts` (whole file, 86 lines) | No importers: `grep -rn "queue-contract"` and grep for every export name both return nothing outside the file. The endpoints it describes now exist in `HCMS-BE/src/queue/queue.controller.ts`. | low | delete |
| D2 | Legacy IndexedDB layer | `lib/db.ts:109-312` (openDB, getDB, dbAdd/Put/Get/GetAll/Delete/GetByIndex, generatePatientId, searchPatients, getTodayVisits, getTodayFollowUps, getUpcomingFollowUps, getPatientVisits, getSetting, setSetting, seedMedicines) and `Settings` interface `:105` | No runtime function is imported anywhere. The only importers are type-only: `lib/providers/types.ts:6,9` (`Patient, Visit, Medicine, Template, PrescribedMedicine`) and `app/(opd)/medicines/page.tsx:11` (`Medicine`). There is also a cycle: `db.ts:48` imports `Bill` from `providers/types`. | med (type churn only) | move types, then delete (Phase 2) |
| D3 | Provider methods with no callers | `lib/providers/api.ts:329` `generatePatientId`, `:352` `getTodayVisits`, `:405` `seedMedicines` + interface `types.ts:963,972,984` | `grep -rnw` outside `lib/providers/` and `lib/db.ts` finds nothing. | low | delete |
| D4 | `useBill` hook + `getBillById` | `lib/hooks/useQueries.ts:290`, `api.ts:477`, `types.ts:1017` | `useBill` has no importers; `getBillById` is only called by `useBill`. | low | delete |
| D5 | `markFollowUp` mutation + `markFollowUpAttended` (3-step POST→PUT→PATCH fallback) | `useQueries.ts:253-260`, `api.ts:361-371`, `types.ts:975` | `followup/page.tsx:59` destructures `markFollowUp` and never calls it. The fallback `PATCH /visits/:id` does not exist on the backend. | low | delete |
| D6 | Provider store "offline mode" scaffolding and `useProvider` | `lib/providers/index.ts:9-25` | `isOfflineMode`/`setOfflineMode` are never read; `useProvider` (`:25`) has 0 importers. `useProviderStore` (6 importers) and `getProvider` (3) are used. | low | simplify (keep `useProviderStore`/`getProvider`, drop the rest) |
| D7 | Unused domain types | `lib/providers/types.ts:287` `PaginatedResponse`, `:615` `PlatformPageMeta` | Each name appears once (its own definition). | low | delete |
| D8 | `GlobalSearch` component never rendered | `components/AppShell.tsx:167-252` | No `<GlobalSearch` anywhere. It also contains a latent re-search loop (`hasPermission` gets a new identity on every render). Note: `DateTime` **is** rendered (`:529`), so keep it and `memo`. | low | delete (keep `DateTime`) |
| D9 | Unused imports in AppShell | `components/AppShell.tsx:14,18,23,24` (`Activity`, `X`, `PanelLeftClose`, `PanelLeftOpen`), plus `Search`, `useProviderStore`, `Patient` once D8 is removed | `grep -cw` = 1 (the import line only). | low | delete |
| D10 | Dead trial flow in onboarding modal | `components/OnboardingPlansModal.tsx:26` (`selectPlan`), `:29` (`trialError`), `:93-107` (`handleSelectTrial`), `:598-640` (trial error UI), `:216` (`!isSuperAdmin` branch) | `handleSelectTrial` appears only at its definition. The non-super-admin branch can't be reached because AppShell logs those users out first (`AppShell.tsx:332-334`). | low | delete (or wire up if a trial CTA is wanted) |
| D11 | Unreachable "expired" branch in SubscriptionBanner | `components/SubscriptionBanner.tsx:49-88` | When the subscription is expired or `daysLeft<=0`, AppShell renders the lock screen instead of the shell (`AppShell.tsx:373-394`), so the banner never sees that state. | low | verify then delete |
| D12 | Dead complaint helpers and orphan datalists in visit forms | `NewVisitForm.tsx:79` QUICK_COMPLAINTS, `:131,:169,:171,:317,:530,:562`, `:96/:107` DOSE/DURATION_OPTIONS + `<datalist>` `:3126-3135`; `EditVisitForm.tsx:26,32-33,43,46,62,64,71,201,229` + datalists `:727-732` | Replaced by `ChiefComplaintsPicker`; no `list="dose-options"` anywhere. | low | delete |
| D13 | Dead datalists in prescription page | `app/(opd)/prescription/page.tsx:16`, `:810-818` | No `list=` attribute references them. | low | delete |
| D14 | Dead drag/touch handlers in queue page | `app/(opd)/appointments/page.tsx:765-830` + state `:417,:422-423,:427`; stray `import { useEffect }` `:60` | No references to the handlers; `setHoveredCardId` is never called. | low | delete |
| D15 | Unused locals in IPD board | `app/(opd)/ipd/page.tsx:67,75-79` (unused mutations), `:111` `availableProcedures`, `:423` `handleOpenPrintDocument`, `:427-457` `handleWhatsAppShare`, `:70` + overlay `:1720` (`isNavigatingPrint`, never true) | One reference each (the declaration). | low | delete |
| D16 | Unused heavy import and handlers on patient detail | `app/(opd)/patients/[patientId]/page.tsx:53` static `jsPDF` import, `:400` `handleSharePDF`, `:94` `ipdLoading`, `:109` `deleteDayLog` | The static `jsPDF` import pulls the PDF library into the patient page bundle for nothing (the print pages import it dynamically). | low | delete |
| D17 | Other unused locals | `CreateBillModal.tsx:47` COMMON_TREATMENTS; `reports/page.tsx:94` `filteredIpdCategoryVisits`, `:162` `peakDay`; `BulkImportModal.tsx:49` `parsing` (set, never read); `ipd/[id]/page.tsx:51` `deleteAdmission`; `ipd/[id]/visit/page.tsx:82` `refetch`; `EditVisitForm.tsx:314-335` `isValid/now/updatedVisit`; `NewVisitForm.tsx:673` `isValid` | grep within file: declaration only. | low | delete |
| D18 | Unused lucide/type imports (≈30 files) | e.g. `ipd/page.tsx` (19 icons), `ipd/[id]/page.tsx` (15), `patients/[patientId]/page.tsx:15-34`, `VisualAnalyticsBoard.tsx` (12), `staff/page.tsx`, `CreateRoleModal.tsx`, `OnboardStaffModal.tsx`, `IpdDischargeModal.tsx`, `IpdPatientJourneyModal.tsx`, `AnalyticsDrilldownModal.tsx`, `MultiDayBillModal.tsx`, `RecordPaymentModal.tsx`, `dashboard/page.tsx:6,30`, `followup/page.tsx:3,8,16,21,22`, `SaveTemplateModal.tsx:6,11`, `DoseSelector.tsx:17`, `VoiceInputButton.tsx:4`, `ConfirmModal.tsx:6`, `ChiefComplaintsPicker.tsx:3,40`, `settings/page.tsx` (Banknote), `IpdBedTransferModal`, `SettingsIpdRooms` | Each one appears once (the import). Lint with `@typescript-eslint/no-unused-vars` will list them all. | low | delete |
| D19 | Exports that are only used inside their own file | `medicationInstructions.ts:36,150`, `excelParser.ts:47`, `session.ts:16,147`, `admin/format.ts:6,8,19`, `analyticsAggregations.ts:28,67`, `useSessionGuard.ts:10`, `useAuth.ts:50`, `useQueries.ts:785` (`platformKeys`), component `*Props` interfaces | Not imported elsewhere; harmless. | low | keep, or un-export (optional) |
| D20 | Dead permission-map entries | `lib/hooks/usePermissions.ts:16` (`'/dashboard'` in ROUTE_MODEL_MAP, handled earlier at `:88`), `:83` (`/subscription`, no such route) | Both are short-circuited or point at a route that doesn't exist. | low | delete |
| D21 | Service-worker push handlers | `public/sw.js:115-156` | No `pushManager.subscribe` anywhere. `notificationclick` calls `openWindow(data.url)` on whatever URL the payload contains. | low | delete (or restrict to same-origin) |
| D22 | Empty route/asset folders and local junk | `app/refund/`, `app/terms/`, `public/screenshots/` (empty), `app/.DS_Store`, `app/(auth)/.DS_Store`, `app/(opd)/.DS_Store`, `lib/.DS_Store` | Empty dirs, no `page.tsx`. `.DS_Store` files are gitignored, local only. | low | delete |

### 1.2 Non-functional UI (N)

| ID | Item | File:line | Evidence | Risk | Action |
|---|---|---|---|---|---|
| N1 | Template **Edit** calls a missing endpoint | `app/(opd)/prescription/page.tsx:263` → `useTemplateMutations().update` → `api.ts:416` `PUT /templates/:id` | `templates.controller.ts` has only POST, GET, DELETE `:id`, so every edit 404s. | med | fix: add `PUT /templates/:id` on the BE, or remove Edit and `updateTemplate` |
| N2 | "Hide treatment on Rx" is not persisted server-side | `NewVisitForm.tsx:749`, `EditVisitForm.tsx:356`, `visits/[visitId]/print/page.tsx:46` (localStorage `hcms_hide_tx_<visitId>`) | `grep hideTreatmentInRx HCMS-BE/src` finds nothing, and `ValidationPipe({whitelist:true})` strips it. Logout clears the key, so after logout or on another device the hidden treatment prints and goes into the WhatsApp text. | med | fix: add the field to BE DTO/entity, drop the localStorage fallback |
| N3 | Structured medicine instruction fields dropped | `NewVisitForm.tsx:3195-3203` sends `instructionKeys, customInstruction, instructionLangs, category, strength, unit` | `HCMS-BE/src/visits/dto/create-visit.dto.ts` `PrescribedMedicineDto` doesn't declare them, so the whitelist strips them; only the `instructions` text survives. | med | verify, then fix BE DTO |
| N4 | Drill-down **Settle** posts to the wrong id | `components/AnalyticsDrilldownModal.tsx:668` `billId={rawVisit?.bill?.id \|\| paymentTarget.id}`, `:669` fake `BILL-xxxxxx` | For IPD rows or unbilled visits it calls `POST /billing/{admissionId or visitId}/payments`, which 404s or hits the wrong bill. | med | fix: IPD → `/ipd/:id/payments`; hide Settle when there's no bill |
| N5 | Journey modal buttons with no handler | `components/IpdPatientJourneyModal.tsx:382` (+ Advance), `:702` (Delete day), `:1128` (Delete record) | The dashboard mounts it (`dashboard/page.tsx:1819-1831`) without `onOpenAdvance/onDeleteDayLog/onDeleteAdmission`, so those buttons do nothing there; "Transfer" just goes to `/ipd`. | low | fix: render only when the handler is passed |
| N6 | Options manager imported but never rendered | `app/(opd)/settings/page.tsx:12` | `SettingsOptions` is imported and never used in JSX, so diseases, complaints and medicine categories can't be managed anywhere. | low | fix: render it in Settings (or delete the component) |
| N7 | Dashboard spins forever on error | `app/(opd)/dashboard/page.tsx:310-311` | The `loading \|\| !stats` check runs before `if (error)`, so `ErrorState` can't be reached. | low | fix: check error first |
| N8 | Print pages spin forever on 403/404 | `visits/[visitId]/print/page.tsx:38-40`; `ipd/[id]/print/page.tsx:23,73` (needs PATIENTS canRead even though `admission.patient` is already loaded) | No error branch. | low | fix |
| N9 | "Payments" deep link ignored | `dashboard/page.tsx:480,1580` → `/followup?tab=payments` | `followup/page.tsx:42` is `useState('today')` and never reads the query. | low | fix with `useSearchParams` |
| N10 | Follow-up "all"/"Did not come" can't show past misses | `followup/page.tsx:63-70` `getUpcomingFollowUps(9999)` | The BE clamps to 365 days ahead (`visits.controller.ts:45-51`), so past NOT_ATTENDED rows never come back. | med | fix (BE "missed" endpoint) |
| N11 | Queue reorder fires an API call on every drag step | `appointments/page.tsx:1227-1232`, `:701-719` | `onReorder` calls POST `/queue/reorder` and shows a toast on each swap; `values` comes from server data, so the optimistic `localQueue` has no effect. | med | fix: commit on drag end |
| N12 | Advance payment method never sent | `NewVisitForm.tsx:213,2433-2437` | `CreateIpdAdmissionInput` has no method field; the CASH/UPI select does nothing. | low | delete or wire to BE |
| N13 | Audit "Export & Prune DB" is offered for every month | `app/(admin)/admin/audit/page.tsx:316-321,390-404` | The BE refuses to prune months inside the 6-year retention (`platform.service.ts:665-673`). | low | fix: disable inside retention, fix copy |
| N14 | Incidents page is fed only by test data | `app/(admin)/admin/incidents/page.tsx:141,148,308` (Simulate/Test Alert ×2), defaults `:45-46`; sidebar badge `AdminShell.tsx:103`; tile `LivePulseWidget.tsx:205` | In HCMS-BE the only incident writer is `createTestIncident` (`platform.service.ts:1040`), yet the copy says "live telemetry". | med | fix: hide the page/badge until real producers exist; put test buttons behind a dev flag |
| N15 | Hard-coded or fake data shown to users | `appointments/page.tsx:564` random `PT-2026-xxx` patientId; `visits/[visitId]/print/page.tsx:31-32` and `ipd/[id]/print/page.tsx:61` ("Dr. Dr. Administrator"); `reports/page.tsx:31`; `staff/page.tsx:97-106,303` (`doctor@clinic.com`, `REG-101`, `MBBS`); `NewVisitForm.tsx:308,2262` and `ipd/page.tsx:280,943,1093` `dailyRate \|\| 500`; `IpdDischargeModal.tsx:73-82` fixed service prices; `OnboardingPlansModal.tsx:69,374,473,559,595,701` and `PaymentModal.tsx:674,701` (₹22 / ₹299 / 15-day; the BE returns `trialPrice/premiumPrice`); `settings/page.tsx:250-251,295` ("Check Status (API)", "API Check Success", "Ref Verified"); `analyticsAggregations.ts:99,141` (IPD payments forced to "UPI", unknown OPD bills to "CASH") | Literals in source with no backend source. | low-med | fix: show "—"/empty or use server values |
| N16 | Misleading offline copy | `components/PwaRegister.tsx:41`, `app/layout.tsx:25`, `app/manifest.ts:7` ("Offline-ready", "Local data remains saved") | `sw.js:73` never caches pages or data. | low | fix copy |
| N17 | Old-visit edit dequeues the patient's *current* queue entry | `app/(opd)/visits/[visitId]/edit/EditVisitForm.tsx:362-377` | Logic copied from create: it completes and removes whatever queue row matches the patient. | med | delete block |
| N18 | Edit form always "dirty", no load error state | `EditVisitForm.tsx:104-106` (`hasFormChanges` true right after load), `:60,145-180` (`visitLoading` unused; on error it renders an empty form) | Every Back/nav prompts "unsaved changes". | low | fix |
| N19 | Misleading error copy | `patients/[patientId]/page.tsx:386-391` (403 → "Patient Not Found"), `patients/page.tsx:220` ("Failed to connect to backend database.") | | low | fix |
| N20 | Reports show zeros while loading or on 403 | `app/(opd)/reports/page.tsx:51-57` | `isLoading` is computed and never used; no error state. The page is gated on REPORTS but reads `/visits` (VISITS) and `/ipd` (IPD). | med | fix |

### 1.3 Unused assets and CSS (A)

| ID | Item | File:line | Evidence | Risk | Action |
|---|---|---|---|---|---|
| A1 | Duplicate favicon SVG | `public/favicon.svg` (83 KB) | Byte-identical to `public/icons/icon.svg` (both md5 `236e9fbd…`). Its only reference is `public/sw.js:17` (runtime cache allow-list); layout and manifest use `/icons/icon.svg` and `app/favicon.ico`. | low | delete + remove from `sw.js:17` + bump `CACHE_NAME` |
| A2 | Empty `public/screenshots/` | | Empty; the manifest declares no `screenshots`. | low | delete (see D22) |
| A3 | Dead CSS: dose-selector family | `app/globals.css:1452-1705` (`.dose-popover*`, `.dose-tab-btn`, `.dose-slot-*`, `.dose-preset-*`, `.dose-item-*`, `.dose-toggle`, …) | `grep -rn "dose-" app components` (excluding globals.css) finds only the `id="dose-options"` datalists (D12), no classNames. | low | delete |
| A4 | Dead CSS: category picker family | `globals.css:2078-2162` (`.category-grid/card/icon/label/sub/check`) | Only hit is the `id="create-category-form"` string. | low | delete |
| A5 | Dead CSS: filter cards and date-range picker | `globals.css:1952-2077` (`.filter-cards-row`, `.filter-cat-card`, `.fc-*`, `.date-range-*`, `.drp-*`) | 0 references. | low | delete |
| A6 | Dead CSS: IPD dashboard grid/cards | `globals.css:2348-2377` and the media block at `:2471` (`.dashboard-ipd-*`, `.ipd-card-bottom-bar`, `.ipd-card-actions`) | 0 references. | low | delete |
| A7 | Dead CSS: misc single classes | `globals.css:295` `.drilldown-cards-wrap`, `:624` `.stat-sub`, `:927` `.payment-qr-box`, `:1027-1034` `.section-title`, `:1055-1056` `.vital-value/.vital-unit`, `:1059-1070` `.followup-item`, `:1197-1198` `.action-col/.action-cell`, `:1413-1422` `.rx-med-row/num/name/dose` (keep `.rx-medicines` at 1412, which is used), `:1775` `.med-row-grid-2`, `:1877` `.hide-mobile`, `:2610` `.animate-pwa-glow` | 0 className references. | low | delete |
| A8 | Possibly dead utility classes | `globals.css:1798-1814` (`.divider`, `.text-secondary/accent/green/red/amber`, `.flex-between`, `.flex-wrap`, `.mt-4/6`, `.mb-4/6`) | Generic names, and Tailwind v4 is also imported (`globals.css:1`), so a Tailwind utility could be shadowing them. | low | verify |

### 1.4 Loopholes: functional and security gaps (L)

| ID | Item | File:line | Evidence | Risk | Action |
|---|---|---|---|---|---|
| L1 | **Reloading any page locks the user on "Restoring session…"** | `components/AppShell.tsx:308,368`; `components/admin/AdminShell.tsx:44,58`; made worse by `lib/hooks/useSupportSession.ts:32-38` | `hasValidSession` requires `!!token`, but `useAuth` keeps the token in memory only (`useAuth.ts:41,114-136` partialize excludes it). After a full reload the token is null, so the shell never renders. Support login sets the token and then hard-reloads (`window.location.href`), which triggers this every time. | med | fix: base the session on the cookie, e.g. call `GET /auth/me` (exists, `auth.controller.ts:102`) on boot and treat a 401 as logout; drop `!!token`; use `router.replace` in support login |
| L2 | **Forbidden screens still render; possible redirect loop** | `AppShell.tsx:337-340,588`; `usePermissions.ts:101-107` | The shell renders `{children}` without checking `canAccessRoute`; only an effect redirects. `getFirstAllowedRoute()` returns `/appointments` (QUEUE-gated) for anyone with PATIENTS read, and also as the final fallback. A user without QUEUE is "redirected" to the page they're already on, which stays mounted. | med | fix: render `LoadingScreen` while `!canAccessRoute(pathname)`; make `getFirstAllowedRoute` walk the same map `canAccessRoute` uses |
| L3 | **Client-only receptionist privileges** | `lib/hooks/usePermissions.ts:36-40,52-69` | Receptionists get QUEUE (all), PATIENTS R/C/U and BILLING (all but delete) in the UI. The BE `PermissionsGuard` checks only `user.permissions` and has no receptionist case, so those buttons 403. Matching by `roleName.includes('receptionist')` is also spoofable by any custom role name. | med | fix: delete the special case; grant through role permissions |
| L4 | **Write actions not gated on the permission the BE enforces** | Billing: `CreateBillModal.tsx:71-73,309-341`, `RecordPaymentModal.tsx:81`, `followup/page.tsx:244-250` (Payments tab), `patients/[patientId]/page.tsx:476,1928`, `EditVisitForm.tsx:424`. IPD: `ipd/page.tsx:525,534,1139,1250,1698`, `ipd/[id]/page.tsx:409,417,436,771,913`, `NewVisitForm.tsx:1905,2056`. Patients/visits: `patients/[patientId]/page.tsx:484,503,1956,2555`, `patients/page.tsx:245,734`, `EditVisitForm.tsx:431,815`. Medicines/templates: `medicines/page.tsx:203,206,279,280`, `prescription/page.tsx` (medicine+template CRUD), `NewVisitForm.tsx:3378`. Options: `ChiefComplaintsPicker.tsx:612`. Settings: "Configure beds" (`ipd/page.tsx:525,880`, `NewVisitForm.tsx:1905`) → `PUT /settings` (SETTINGS canUpdate) | `grep hasPermission('BILLING'\|'IPD'\|'MEDICINES'\|'TEMPLATES'\|'OPTIONS'\|'SETTINGS'` finds nothing in any page or component (only inside hooks to disable queries). | med | fix: gate each control on `hasPermission(model, action)` |
| L5 | Sidebar and route map disagree | `AppShell.tsx:81-87` IPD nav uses `VISITS` (route map and BE use `IPD`); `:59-65` Appointments nav uses `PATIENTS` (route map uses `QUEUE`); `:88-93` Prescription uses `VISITS` while the page is medicine/template CRUD (MEDICINES/TEMPLATES); `:481-487` hard-codes the super-admin-only list a second time | Links appear that then bounce, or are hidden from users who can open the page. | low | fix: derive nav visibility from `canAccessRoute(item.href)` |
| L6 | UPI ID editable at the point of payment | `components/UpiQrCode.tsx:25,71-79,246`; callers `RecordPaymentModal.tsx:303`, `IpdDischargeModal.tsx:1401` (no `onUpiIdChange`), `CreateBillModal.tsx:301-307` (swallows the PUT error) | "Change UPI" is always visible. The QR immediately encodes whatever was typed, unsaved, so any staff member can show a patient a QR that pays an arbitrary account, and it toasts "updated" without saving. | high | fix: read-only unless SETTINGS canUpdate; persist through settings only |
| L7 | Discharge creates the bill first, with no rollback | `components/IpdDischargeModal.tsx:470` (createBill) then `:488` (discharge) | If discharge fails (e.g. BILLING but no IPD update), the bill is orphaned and a retry creates a duplicate. | high | fix: one BE transaction, or an idempotent bill per admission |
| L8 | Bed occupancy taken from a tab-filtered query | `app/(opd)/ipd/page.tsx:72` `useIpdAdmissions({ status: tab })`, `:184-232,:272-288` | On the DISCHARGED tab every bed shows vacant and `vacantBedOptions` offers occupied beds, so double-booking is possible. | high | fix: occupancy from a separate `status:'ADMITTED'` query |
| L9 | Destructive actions without confirmation | `SettingsIpdRooms.tsx:215,236-251` (remove room/bed saves at once, no occupancy check, also saves unrelated unsaved edits); `admin/organizations/[orgId]/page.tsx:301` (verify-doctor toggle), `:217,333,527-541` (disable subscription or user, no reason); `admin/announcements/page.tsx:254` (activate toggle); several use `window.confirm`/`prompt` (`ipd/page.tsx:381,462`, `ChiefComplaintsPicker.tsx:612`) | | med | fix: use `ConfirmModal` and require a reason (the DTO already accepts `reason`) |
| L10 | Purge card copy understates impact | `admin/organizations/[orgId]/page.tsx:420` "mock patients, test clinical visits" | BE deletes **all** patients, visits and queue rows for the org (`platform.service.ts:1417-1483`); only the modal at `:586` says so. | med | fix copy; add reason field |
| L11 | `ConfirmModal` doesn't await `onConfirm` | `components/ConfirmModal.tsx:211`; callers with no try/catch: `patients/[patientId]/page.tsx:326,343,1966`, `prescription/page.tsx:250,576`, `SettingsOptions.tsx:36-41`, `SettingsTemplates.tsx:29-37` | Unhandled rejections; the success toast logic is skipped; double-submit is possible. | low | fix (await, show a loading state) |
| L12 | `window` globals for the unsaved-visit guard | `AppShell.tsx:508,671-696`; `NewVisitForm.tsx:466-489`; `EditVisitForm.tsx:112-130` (`__hcms_has_unsaved_visit`, `__hcms_save_visit_handler`) | An untyped cross-component channel. | low | refactor to a small zustand store or context (M-phase) |
| L13 | `window.location` misuse | `patients/[patientId]/page.tsx:122-136` (reads `location.search` in a `useState` initializer, a hydration-mismatch risk, plus `history.replaceState`); `PaymentModal.tsx:107-114` (router.replace + refresh + `location.replace`); `useSupportSession.ts:38` | Next 16 docs: use `useSearchParams` / router. `session.ts:141` (`location.replace('/login')` on logout) and `settings/page.tsx:89` (reload after "clear device data") are intentional; keep them. | low | fix the first three |
| L14 | Patient data may reach the console | `NewVisitForm.tsx:800` `console.error(ipdErr)` (the axios error carries the request body: patientId, diagnosis), `:771`; `EditVisitForm.tsx:375` | The other 6 `console.error` calls carry no PHI. | low | fix: log a message only |
| L15 | CSV export: formula injection and broken escaping | `reports/page.tsx:170-320` (3 builders), `AnalyticsDrilldownModal.tsx:143-166` (`encodeURI` cuts the file at `#`, dates and beds not quoted) | Values starting with `= + - @` are not neutralised. | med | fix via one `lib/utils/csv.ts` (M7) |
| L16 | Wrong local date | `NewVisitForm.tsx:143,707`, `dashboard/page.tsx:142`, `followup/page.tsx:125,922`, `EditVisitForm.tsx:165` (`toISOString().slice(0,10)`); `VisualAnalyticsBoard.tsx:118-151` (month presets shift one day in IST), `:158` "All time" = 2020-01-01 | Wrong date between 00:00 and 05:30 IST. | low | fix with one `todayLocalISO()` helper |
| L17 | Missing error states that fake "all clear" | `components/admin/LivePulseWidget.tsx:17,41-50`, `LiveActivityFeed.tsx:34` | No `isError` handling; on failure they show 0 and "all systems clear". | low | fix |
| L18 | Onboarding modal flag never resets | `AppShell.tsx:335` sets `showOnboardingPlans=true` only in the locked branch; `:703` `isOpen={showOnboardingPlans \|\| subLock.isLocked}` (the second operand is always false here) | It probably reopens as "Welcome" after payment unlocks. | low | verify, then fix |
| L19 | API base-URL fallback contradicts the policy | `lib/providers/api.ts:109` `\|\| '/api'` (the comment at `:95` says no same-origin fallback), `components/PaymentModal.tsx:29` | | low | fix: fail fast in dev too |
| L20 | Interceptor treats a user with no role as super admin | `api.ts:150-153` | Differs from `usePermissions`. | low | fix: use the shared helper (M5) |
| L21 | Role defaults are not least-privilege | `components/CreateRoleModal.tsx:39-45,74-82` | New roles default to canRead on every model, including BILLING, IPD and REPORTS. The STAFF row has no effect (`/organization/*` is SUPER_ADMIN-only on the BE); REPORTS is not enforced by any BE route. | med | fix defaults; label STAFF/REPORTS as UI-only |
| L22 | Privacy notice is still a template | `app/privacy/page.tsx:24,29,68,86` (`[date]`, `[legal entity]`, `[Hosting provider]`, `[email]`) | Linked from `login/page.tsx:279` and `signup/page.tsx:272`. | med | fill in before launch (keep the page) |
| L23 | Signup validation mismatch | `lib/validations/schemas.ts:49-65,99-115` vs `HCMS-BE/src/auth/dto/signup.dto.ts` | Client: phone = 10 digits, names ≥ 2 chars. Server: no format or MaxLength checks (password has no 72-byte bcrypt cap); signup sends the untrimmed `form` (`signup/page.tsx:90`). | low | fix (mostly BE) |
| L24 | Accessibility: zoom disabled | `app/layout.tsx:19-20` `maximumScale:1, userScalable:false` | | low | fix |

Checked and found clean (no action): no `dangerouslySetInnerHTML`, `document.write` or `innerHTML` anywhere. No TODO/FIXME/HACK comments. No hard-coded secrets or Razorpay keys (the key comes from `orderRes.key`). The only external URLs are `wa.me`, `api.whatsapp.com` and `checkout.razorpay.com`. Every localStorage/sessionStorage key is prefixed `hcms_`/`hcms-`, holds no PHI, and is wiped by `logout()` (`session.ts:31-44,132`), except `hcms_pwa_installed` (intentional) and next-themes' `theme`. `sw.js` never caches API responses or navigations and handles `CLEAR_CACHES`. The React Query cache is cleared on login (`startFreshSession`), logout and support-session start, so no stale data from another clinic. There is no `next`/`redirect` query parameter, so no open redirect. AdminShell nav links all resolve.

### 1.5 Duplication (M)

| ID | Item | Files | Evidence | Risk | Action |
|---|---|---|---|---|---|
| M1 | NewVisitForm vs EditVisitForm | `visits/new/NewVisitForm.tsx` (4030 lines) and `visits/[visitId]/edit/EditVisitForm.tsx` (984) | Copied: unsaved-guard (`:466-489` vs `:111-132`), hide-treatment pref (`:432-449` vs `:98-102`), applyTemplate/addMedicine/updateMed/removeMed/addNewMedicine (`:570-634` vs `:235-283`), scrollToError (also `patients/new:105-114`), validation, payload builder, queue dequeue, template/exit modals. | med | merge into `useVisitForm()` + shared sections |
| M2 | IPD round editor page vs modal | `ipd/[id]/visit/page.tsx` (1445) and `components/IpdDayLogModal.tsx` (1446) | Both define `CLINICAL_STATUS_CHIPS` `:51` and `ROUND_SESSION_PRESETS` `:63` and build the rate catalogue (`:283` / `:249`). Day-log-from-rounds rebuild is also in `ipd/[id]/page.tsx:141-187`. | med | merge into `<IpdRoundForm>` + `lib/utils/ipd.buildDayLogFromRounds()` |
| M3 | Bill item editing and payment pickers | `CreateBillModal.tsx:41-46,256-300,1014-1085`; `IpdDischargeModal.tsx:64-71,306-330,1371-1405`; `RecordPaymentModal.tsx:240-310`; IPD advance modal `ipd/page.tsx:1650-1700` | Same item rows, add/remove handlers and CASH/UPI+QR picker in 3-4 places. `MultiDayBillModal` is a read-only statement, not a duplicate. | med | merge: `useBillItems()`, `<BillItemsEditor>`, `<PaymentMethodPicker>`; make the IPD advance modal reuse `RecordPaymentModal` |
| M4 | Stay-days and bed-rate maths | `lib/utils/ipd.ts:156` `getAdmissionStayDays` (0 callers), inlined ≈12×: `ipd/page.tsx:249,992,1153`, `ipd/[id]/page.tsx:69`, `ipd/[id]/print:52`, `IpdPatientJourneyModal.tsx:69`, `IpdDischargeModal.tsx:151`, `reports:204,737`, `analyticsAggregations.ts:243`, `patients/[patientId]:150,584,2032-2050`, `dashboard:241-247`; `\|\| 500` rate ×5; three bed-matching heuristics (`IpdBedTransferModal.tsx:34-66`, `ipd/page.tsx:190-232`, `getBedDailyRate`) | IPD screen totals ≠ report totals (reports use `cumulativeCharges` without accrued bed charges). | med | merge into `lib/utils/ipd.ts` (`getAdmissionStayDays`, `getAdmissionFinancials`, `matchAdmissionToBed`) |
| M5 | Permission and role derivations | `usePermissions.ts` vs `AppShell.tsx:57-128,481-487` (nav `model` + hard-coded super-admin list), `api.ts:150-153`, `appointments/page.tsx:374-381` (`roleName.includes('admin'/'doctor')`), `useQueries.ts:805` (`platformRole==='AMAN'` instead of `isPlatformAdminUser`), `OnboardStaffModal.tsx:30-35` (hides roles containing "admin"); model label maps in `staff/page.tsx:42-55` and `CreateRoleModal.tsx:17-30` | Several sources of truth for one question. | med | merge: one `ROUTE_MODEL_MAP` + `canAccessRoute` drives nav; one `isSuperAdminUser()`; one `MODEL_LABELS` |
| M6 | Session/hydration wait | `AppShell.tsx:313-322`, `AdminShell.tsx:36-47`, `app/page.tsx:13-31`, `login/page.tsx:50-68`, `signup/page.tsx:22-36` | 5 implementations; the `hasValidSession`/`useSessionGuard` wiring appears twice. | med | merge into `useHydratedSession()` (do it together with the L1 fix) |
| M7 | Print/share, WhatsApp, CSV helpers | html2canvas+jsPDF share: `visits/[visitId]/print:90-140` ≈ `ipd/[id]/print:163-215`. WhatsApp link/phone normalisation 7-8×: `followup:155-157`, `visits print:86-88`, `ipd print:158-160`, `ipd/page:456`, `CreateBillModal:392`, `MultiDayBillModal:338-339`, `IpdDischargeModal:544` (`startsWith("91")` bug), `IpdPatientJourneyModal:201`, `AnalyticsDrilldownModal:625`, `admin/ClinicOnboardingCard:36-38`. CSV ×4 (L15). | | low | merge: `lib/utils/printPdf.ts`, `lib/utils/whatsapp.ts`, `lib/utils/csv.ts` |
| M8 | Subscription maths | `useAuth.ts:56-82` `checkSubscriptionLock`, `SubscriptionBanner.tsx:19-27`, `OnboardingPlansModal.tsx:52-65`, `api.ts:141-166`, `admin/format.ts:19-44` | Same end-date and days-left logic 5×. | low | merge into `lib/subscription.ts` |
| M9 | Formatters and constants | `components/admin/format.ts` (formatDate/DateTime/Currency) used only by admin; `toLocaleString('en-IN')` inlined ≈90×; `COMMON_CONDITIONS` ×3 (`appointments:51`, `patients/new:15`, `patients/[id]:67`); `DEFAULT_CHIEF_COMPLAINTS` vs QUICK_COMPLAINTS; default fees/service rates `settings:95-130` vs `CreateBillModal:239`; `MEDICINE_CATEGORIES` `medicines/page.tsx:16-21` ignores the managed options; age-from-DOB (`visits print:43`, `patients/[id]:383` by year only vs `patients/new:76` correct) | | low | merge into `lib/utils/format.ts`, `lib/constants/*` |
| M10 | Duplicate screens/flows | Registration modal in `appointments:428-498` vs `patients/new`; edit-patient validation `patients/[patientId]:271-312` vs `patients/page:126-170`; reschedule modal `dashboard:1648-1741` vs `followup:864-960`; queue start/call/complete `dashboard:92-131` vs `appointments:619-656` (they behave differently: one removes, one doesn't); medicine CRUD tab in `prescription/page.tsx` vs `/medicines`; template editor in `prescription` vs `SaveTemplateModal` | | med | merge (decide one owner screen each) |
| M11 | 11 near-identical donut blocks | `VisualAnalyticsBoard.tsx:872-1014` | | low | config array |

### 1.6 package.json (P)

| ID | Item | Evidence | Risk | Action |
|---|---|---|---|---|
| P1 | `clsx` | No `from 'clsx'` in `app components lib`. | low | remove |
| P2 | `tailwind-merge` | No import. | low | remove |
| P3 | `date-fns` | No import (all dates are formatted with `toLocale*`). | low | remove (or adopt it in M9 instead of hand-rolled helpers) |
| P4 | `@types/qrcode` in `dependencies` | It's a types-only package. | low | move to `devDependencies` |
| P5 | `html2canvas` imported but not declared | `visits/[visitId]/print/page.tsx:95`, `ipd/[id]/print/page.tsx:168` import it dynamically. It's installed only as an *optional* dependency of `jspdf` (`package-lock.json:5003`). | med (silent break if jspdf drops it) | add an explicit dependency |
| P6 | `@tanstack/react-query-devtools` in `dependencies` | Rendered only when `NODE_ENV==='development'` (`AppProvider.tsx:16`), but statically imported, so it must be installed at build time. | low | keep (moving it is optional) |
| P7 | `xlsx` from the SheetJS CDN tarball | Used by `lib/excelParser.ts:1`; 0.20.3 is the patched line. | — | keep |

---

## 2. Phased plan

Before starting: work on a branch off `dev`, then run and record a baseline:

```bash
npx tsc --noEmit
npm run lint
NEXT_PUBLIC_API_URL=https://api.example.com/api npm run build   # prod build requires the env var (next.config.ts:7-11)
```

Every phase below ends with **tsc + lint + build** passing, plus the listed click-through. Each phase should be its own commit so it can be reverted alone.

### Phase 1: Safe deletions (no behaviour change)

Delete files and folders:
- `lib/api/queue-contract.ts` (D1)
- `app/refund/`, `app/terms/`, `public/screenshots/`, all `.DS_Store` (D22, A2)
- `public/favicon.svg` (A1), and in the same commit remove `'/favicon.svg'` from `public/sw.js:17` and bump `CACHE_NAME` to `hcms-pwa-v3` (`sw.js:2`)

Edit (pure removals):
- `lib/providers/api.ts` + `lib/providers/types.ts`: remove `generatePatientId`, `getTodayVisits`, `seedMedicines`, `getBillById`, `markFollowUpAttended`, `PaginatedResponse`, `PlatformPageMeta` (D3, D4, D5, D7)
- `lib/hooks/useQueries.ts`: remove `useBill` (`:290`) and `markFollowUp` (`:253-260`, plus it from the return at `:274`); `app/(opd)/followup/page.tsx:59` drop `markFollowUp` from the destructure
- `lib/providers/index.ts`: drop `isOfflineMode`, `setOfflineMode`, `useProvider` (D6)
- `lib/hooks/usePermissions.ts`: drop the `'/dashboard'` map entry and the `/subscription` check (D20)
- `components/AppShell.tsx`: delete `GlobalSearch` (`:167-252`) and the unused imports (D8, D9); keep `DateTime` and `memo`. Move the mid-file `import { memo }` (`:131`) to the top.
- `components/OnboardingPlansModal.tsx`: delete the trial flow and the `!isSuperAdmin` branch (D10)
- Unused locals and imports: D12-D18 (run `npx eslint --rule '@typescript-eslint/no-unused-vars: error' app components lib` and clear the list)
- `public/sw.js:115-156`: remove push/notificationclick (D21)
- `app/globals.css`: delete A3-A7 blocks; leave A8 for a visual check
- `package.json`: remove `clsx`, `tailwind-merge`, `date-fns`; move `@types/qrcode` to devDependencies; add `html2canvas` explicitly (P1-P5); run `npm install` to update the lock file

Verify:
- `tsc`, `lint`, `build` pass; `grep -rn "favicon.svg\|queue-contract\|useBill\b\|markFollowUp\b\|seedMedicines" app components lib public` returns nothing
- Click through: login → dashboard (super admin), sidebar collapse (Ctrl+B), New Visit (complaints picker, dose selector), Prescription, Follow-up (all tabs), IPD board, Patient detail, Settings, admin console. Check the theme toggle and that the dose selector and modals look unchanged (CSS removal).
- PWA: in DevTools > Application, confirm the new SW activates, the old cache is deleted, and offline.html shows when offline.

### Phase 2: Retire `lib/db.ts` (type migration)

1. Move `Patient`, `PrescribedMedicine`, `Visit`, `Medicine`, `Template` (`lib/db.ts:3-103`) verbatim into `lib/providers/types.ts`, where `Bill` already lives, so the `db.ts ↔ types.ts` cycle disappears. Drop the `Settings` interface (unused).
2. Replace `types.ts:6` (`import type {…} from '@/lib/db'`) and `:9` (re-export) with the local definitions; the existing `export type { … }` names stay the same, so all 40 importers of `@/lib/providers/types` are unaffected.
3. `app/(opd)/medicines/page.tsx:11`: import `Medicine` from `@/lib/providers/types`.
4. Delete `lib/db.ts`.
5. **Keep** `clearLocalDatabase()` in `lib/auth/session.ts:63-76` and its call in `settings/page.tsx:86`. It deletes the old `hcms_db` IndexedDB from devices that used the offline build. Optionally also call it once from `logout()`.

Verify: `grep -rn "lib/db" app components lib` is empty; `tsc` passes; open Medicines (list, add, edit), New Visit (add medicine, apply template), Patient detail (visit list), Prescription templates.

### Phase 3: Critical fixes (security and correctness)

Order matters: L1 first, because nothing else can be tested across reloads until it works.

1. **L1 session**: in `AppShell.tsx:308` and `AdminShell.tsx:44`, stop requiring `token`. On hydration, if `isAuthenticated`, call `GET /auth/me` (cookie) and log out on 401. Keep `isTokenExpired` only when a token is actually present (CLI/operator). `useSupportSession.ts:38`: `router.replace('/dashboard')` instead of a hard reload. Do this together with M6 (`useHydratedSession`).
2. **L2 route gate**: in AppShell, render `LoadingScreen` while `!canAccessRoute(pathname)`. Rewrite `getFirstAllowedRoute` to return the first entry in ROUTE_MODEL_MAP order that `canAccessRoute` allows, with a "no access" screen as the fallback instead of `/appointments`.
3. **L3**: delete the receptionist special case (`usePermissions.ts:36,52-69`) and fix `isSuperAdmin` (`:39-40`). Tell clinic owners to grant QUEUE/PATIENTS/BILLING on the receptionist role (the BE already supports it).
4. **L5**: nav visibility = `canAccessRoute(item.href)`; remove the `model` field and the hard-coded list at `:481-487`.
5. **L4**: add `hasPermission` gates to every write control listed in L4.
6. **L6**: make `UpiQrCode` read-only unless `hasPermission('SETTINGS','canUpdate')`; never render a QR for an unsaved ID; surface PUT errors.
7. **L7**: move bill+discharge into one BE endpoint (or make bill creation idempotent per admission) and update `IpdDischargeModal.tsx:444-501`.
8. **L8**: separate `useIpdAdmissions({ status: 'ADMITTED' })` for occupancy in `ipd/page.tsx`.
9. **N1**: add `PUT /templates/:id` to HCMS-BE (TEMPLATES canUpdate), or remove Edit and `updateTemplate`.
10. **N2/N3**: add `hideTreatmentInRx` and the structured medicine fields to the BE DTOs/entity; then remove the `hcms_hide_tx_*` localStorage code from the three files.
11. **N4**: fix the drill-down Settle target; hide it when there's no bill.
12. **N17**: delete the dequeue block in `EditVisitForm.tsx:362-377`.
13. **N15 (fake data)**: remove the random patientId (`appointments:564`; abort if the server returned none), the "Dr. Administrator"/clinic/staff placeholders, and the hard-coded prices (read `trialPrice/premiumPrice` from subscription status).
14. **N14**: hide the Incidents nav item, badge and page (or put them behind a flag) until real producers exist; put the test buttons behind `NODE_ENV==='development'`.
15. **L14**: replace `console.error(err)` with message-only logs in the visit forms.

Verify (use 3 test accounts: owner/SUPER_ADMIN, a custom role with only PATIENTS+VISITS read, a receptionist role with QUEUE+PATIENTS+BILLING granted on the BE):
- Reload on every OPD and admin page: no stuck "Restoring session…". Log out in tab A and confirm tab B logs out. Start a support session from `/admin/organizations/[orgId]` and confirm it lands on the dashboard.
- As the limited role, type `/staff`, `/settings`, `/ipd`, `/appointments` in the address bar: no page content flashes, you land on an allowed screen, no redirect loop. The sidebar shows only allowed items.
- As the limited role, open patient detail, IPD, medicines and prescription: no write buttons that end in a 403 toast.
- Billing: create a bill and record a payment (UPI QR shows the saved ID; the "Change UPI" control is only visible to the owner). Discharge with a forced failure leaves no orphan bill.
- IPD: switch to the Discharged tab, then back to grid: occupied beds stay occupied; the admit form doesn't offer them.
- Edit a template (prescription page) and save. Create a visit with "hide treatment", log out, log in on another browser, print: treatment stays hidden.
- Edit an old visit while the patient is in today's queue: the queue entry is untouched.

### Phase 4: Medium fixes

- N5 (journey modal buttons), N6 (render `SettingsOptions` in Settings), N7, N8, N9 (`useSearchParams` for `?tab=`), N10 (BE missed-follow-ups endpoint), N11 (commit reorder on drag end), N12, N13, N16, N18, N19, N20
- L9/L10 (ConfirmModal + reason everywhere, purge copy), L11 (await in ConfirmModal + loading), L13, L15 (CSV helper with formula neutralisation), L16 (`todayLocalISO()`), L17, L18, L19, L20, L21 (least-privilege role defaults), L23, L24
- Consider adding `app/(opd)/error.tsx`, `app/(admin)/error.tsx` and `app/not-found.tsx` (Next 16 file conventions, see `03-api-reference/03-file-conventions/error.md`, `not-found.md`) so a thrown render error doesn't blank the shell.
- L22: fill in the privacy notice placeholders (content task, not code).

Verify: dashboard error (stop the BE and confirm `ErrorState` shows); print a visit for a deleted patient (error, no spinner); export a report CSV with a patient named `=HYPERLINK(...)` and open it in Excel; test date presets just after midnight IST (or mock the clock); confirm the admin pulse widget shows an error when `/platform/live-pulse` fails.

### Phase 5: Refactors and merges

Do these one at a time, in this order, with full click-throughs after each:
1. M5 permissions single source (partly done in Phase 3)
2. M6 `useHydratedSession` (partly done in Phase 3)
3. M4 IPD maths into `lib/utils/ipd.ts`
4. M7 `printPdf.ts` / `whatsapp.ts` / `csv.ts` (fixes the `startsWith("91")` bug)
5. M8 `lib/subscription.ts`; M9 formatters/constants (`lib/utils/format.ts`, `lib/constants/*`)
6. M3 billing primitives (`useBillItems`, `<BillItemsEditor>`, `<PaymentMethodPicker>`)
7. M2 `<IpdRoundForm>` shared by `ipd/[id]/visit` and `IpdDayLogModal`
8. M1 `useVisitForm` shared by NewVisitForm and EditVisitForm; L12 (replace `window.__hcms_*` with a store) goes here
9. M10 decide one owner screen for registration, reschedule, queue actions, medicine CRUD and template editing
10. M11 donut config array

Verify after each: tsc/lint/build; the screens touched by that refactor (listed in the M table); and for M1/M2/M3 a full OPD visit → bill → payment → print and an IPD admit → round → day log → discharge → print run.

---

## 3. Do NOT remove

These look unused, or are only reached indirectly, but are needed:

- **Next.js conventions**: `app/layout.tsx`, `app/(opd)/layout.tsx`, `app/(admin)/layout.tsx`, `app/(auth)/layout.tsx`, every `page.tsx` (incl. thin wrappers `visits/new/page.tsx`, `visits/[visitId]/edit/page.tsx` that render `NewVisitForm`/`EditVisitForm`), `app/manifest.ts` (served as `/manifest.webmanifest`, referenced by `layout.tsx:35` and precached by `sw.js:8`), `app/favicon.ico` (precached `sw.js:13`), `app/globals.css`, `next-env.d.ts`, `next.config.ts` (CSP and the `/sw.js` no-cache header), `postcss.config.mjs`, `eslint.config.mjs`, `tsconfig.json`.
- **Service worker and PWA assets**: `public/sw.js` (registered by `components/PwaRegister.tsx:14`), `public/offline.html` (`sw.js:3`), `public/icons/icon-192x192.png`, `icon-512x512.png`, `apple-touch-icon.png`, `icon.svg` (layout, manifest, sw precache), `maskable-icon.png` (manifest only), `logo.png` (login, signup, AppShell, LoadingScreen, reports).
- **Dynamic and indirect imports**: `await import('jspdf')` and `await import('html2canvas')` in both print pages; `await import('@/lib/providers/api')` in `lib/auth/session.ts:118` (avoids an import cycle); the `toast-${type}` dynamic class (`components/Toast.tsx`, so keep `.toast-success/.toast-error/.toast-info`); the `.dark` selector paired with `[data-theme='dark']` in `globals.css:54-55`.
- **Legacy cleanup that stays after `db.ts` is deleted**: `clearLocalDatabase()` (`session.ts:63-76`) and the "Clear data on this device" action (`settings/page.tsx:80-90`). They remove old offline-mode IndexedDB data from existing devices.
- **Intentional security work (uncommitted)**: cookie sessions (`withCredentials`, `/auth/logout` call in `logout()`, `skipAuthLogout`), MFA (`components/SecurityMfaCard.tsx`, MFA step in `app/(auth)/login/page.tsx`, `authVerifyMfa/mfaSetup/mfaEnable/mfaDisable`), `components/PatientPrivacyActions.tsx` (+ `exportPatientData`/`erasePatient`), `components/PhiAccessLogCard.tsx` (+ `listPhiAccess`), BILLING/IPD models in `AppModel` and `CreateRoleModal`, `app/privacy/page.tsx` (fill in placeholders; don't delete), the in-memory `token` field in `useAuth` (operator/CLI fallback; only its *use as a session requirement* is the bug in L1).
- **Used but easy to mistake for dead**: `useProviderStore` (6 importers) and `getProvider` (3); `DateTime` in AppShell (rendered at `:529`); `useSessionGuard`; `lib/queryClient.ts` (used by `session.ts` and `AppProvider`); `@tanstack/react-query-devtools` (dev-only render, static import); `getIpdAdmission`'s 404 → list fallback (`api.ts:494-505`; the BE has `GET /ipd/:id`, so it can probably be simplified later — verify); `PATCH /organization/staff/:id` and `roles/:id` exist on the BE with no FE caller, which is a missing feature, not dead FE code.
- **A8 utility classes**: keep until visually verified; Tailwind v4 is also loaded.

---

## 4. Counts

| Category | Items |
|---|---|
| Dead code (D) | 22 |
| Non-functional UI (N) | 20 |
| Unused assets / CSS (A) | 8 |
| Loopholes (L) | 24 |
| Duplication (M) | 11 |
| package.json (P) | 7 (5 actionable) |
| **Total** | **92** |

Items that need a **backend** change to finish: N1 (`PUT /templates/:id`), N2/N3 (visit DTO fields), N10 (missed follow-ups), L7 (atomic discharge+bill), L23 (signup DTO limits).
