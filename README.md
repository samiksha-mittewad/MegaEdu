# MegaEducationWebsite

## MEGA'S Education Consultancy & Admission Management System

Phase 1 establishes the frontend foundation for the consultancy in Akola, Maharashtra. Public and admin sections are development previews.

### Local development

Use Node.js 20.19+ on the 20.x line, or Node.js 22.12+.

```sh
npm ci
cp .env.example .env
npm run dev
```

Vite serves the application on port 5173 by default. Visit `/admin/login` for the sign-in placeholder or `/admin/dashboard` for the admin layout.

```sh
npm run typecheck
npm run lint
npm run build
npm run preview
```

The production output is in `dist/`. Configure the hosting service to serve `index.html` for application routes so direct links work.

### Frontend architecture

| Location | Purpose |
| --- | --- |
| `src/routes`, `src/pages` | Route configuration and public/admin screens |
| `src/components/layout` | Public, admin, sign-in and responsive navigation layouts |
| `src/components/ui`, `src/components/common` | Shadcn-compatible primitives, data display and shared feedback states |
| `src/styles`, `src/assets` | Tailwind brand tokens, typography and local imagery |
| `src/features` | Boundaries for prediction, college exploration, enquiries, appointments and admin |
| `src/config`, `src/context`, `src/hooks`, `src/utils` | Configuration, app providers and frontend utilities |
| `src/types`, `src/services`, `src/mocks` | Domain models, adapter contracts, Axios and the development adapter |

The design system uses Poppins and Inter, semantic colour tokens, Radix-based keyboard interactions and reduced-motion-aware transitions. The homepage photograph is generated illustrative imagery. React Hook Form and Recharts are installed for later form and reporting work.

### Data sources

`VITE_USE_MOCK_API=true` is the default. The development adapter returns empty collections and reports prediction as unavailable. The college preview checks the selected adapter through TanStack Query and displays loading, error and ready states.

Set `VITE_USE_MOCK_API=false` and configure `VITE_API_BASE_URL` to use the Axios adapter once a compatible API is available. The provisional routes and response shapes are defined in `src/services/http-adapter.ts` and `src/types/domain.ts`. Restart Vite after changing environment variables. Vite exposes these values in the browser bundle, so keep credentials out of them.

Admin routes are openly accessible development placeholders. Sign-in, authorization, booking, admissions, predictions, analytics and other operational workflows are deferred.
