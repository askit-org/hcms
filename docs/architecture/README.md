# hcms frontend architecture diagrams

PlantUML diagrams of the HCMS web app (Next.js 16 App Router, React 19, Zustand, TanStack Query, axios). They were drawn from the code, including the uncommitted working-tree changes (MFA login step, `SecurityMfaCard`, `PatientPrivacyActions`, `PhiAccessLogCard`, cookie-based sessions, BILLING/IPD permissions). Anything the code leaves unclear is called out in a `note` inside the diagram.

The backend diagrams (ERD, NestJS components, request pipeline, auth, clinical and platform sequences, RBAC, deployment) are in the `HCMS-BE` repository under `docs/architecture/`.

| File | What it shows |
|---|---|
| [`frontend-components.puml`](frontend-components.puml) | Every `page.tsx`, grouped by route group and layout: the root layout, `/`, `/privacy`, `(auth)` with AuthLayout, `(opd)` with AppShell, and `(admin)` with AdminShell. For each page it lists the major components and the `use*` hooks it uses. It also shows the AppShell and AdminShell guard rules and the `lib/` data layer. |
| [`frontend-state.puml`](frontend-state.puml) | Client state and data flow. Covers which Zustand `useAuth` fields are persisted to `localStorage` and which stay in memory (the token). Also the TanStack Query cache settings, the axios client (`withCredentials`, Bearer from memory), the 401 and `SUBSCRIPTION_EXPIRED` interceptors, `useSessionGuard` (expiry, 30-minute idle, cross-tab), the service-worker cache rules, and the 7-step `logout()` teardown. |
| [`frontend-sequences.puml`](frontend-sequences.puml) | Login, including the MFA challenge step. Route guarding through AppShell and `usePermissions`. Background expiry and idle logout. The 401 interceptor leading to `logout()`, then `/login` with a reason toast. Starting and exiting an operator support session. |

## Rendering

You need PlantUML, which requires Java. Graphviz is needed for the component and state layouts.

```bash
cd docs/architecture
plantuml -tsvg *.puml
```

That writes one `.svg` next to each `.puml`. Use `-tpng` for PNG output. If you use the jar directly:

```bash
java -jar plantuml.jar -tsvg docs/architecture/*.puml
```

In VS Code, install the *PlantUML* extension (`jebbs.plantuml`), open a `.puml` file, and press `Alt+D` (`Option+D` on macOS) to preview. Run *PlantUML: Export Current Diagram* to save it as SVG or PNG.

## Notes for maintainers

- **Route groups:** `(auth)`, `(opd)` and `(admin)` only choose a layout and do not appear in URLs.
- **No `proxy.ts`:** Next 16's replacement for `middleware.ts` is not used, so every route guard runs in the browser (AppShell or AdminShell). The API enforces authorization independently.
- **New page under `(opd)`:** add its path prefix to `ROUTE_MODEL_MAP` in `lib/hooks/usePermissions.ts`. Non-admins are denied any path that is not listed. Then update `frontend-components.puml`.
