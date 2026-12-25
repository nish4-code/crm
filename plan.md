# Technical Specification & Master Plan — Payment Reconciliation Billing CRM (Peru)

## 1. Scope & Tech Stack (Phase 1)

### 1.1 Objective
Centralize collections management for Peruvian businesses (ISPs, recurring services, SMBs) by reading real-time Yape notifications via Android + MacroDroid, automatically reconciling only unambiguous payments, and resolving edge cases in a 1-to-2-click review inbox with S/ 0 gateway fees.

### 1.2 Official Stack
- **Backend:** Laravel (latest stable release, PHP 8.3+)
- **Frontend:** Inertia.js + React + TypeScript + Tailwind CSS + shadcn/ui + Lucide React
- **Database:** PostgreSQL 16+
- **Queues & Cache:** Redis
- **Capture (Phase 1):** MacroDroid on Android (authenticated HTTP POST request)
- **Timezone:** `America/Lima` (UTC-5) for application and display; stored as `timestamptz`
- **Currency & Precision:** Integer cents (`bigint`) in database and domain logic. `float` or `double` are strictly prohibited

### 1.3 Out of Scope for Phase 1
- Parsers for other banks (Plin, BCP, BBVA, Interbank) — *only the interface and resolver will be in place*.
- Excel/CSV statement imports.
- IMAP email parsing.
- Payment gateways (Culqi, Mercado Pago, Kashio).
- Custom native Android app.
- Partial payments or a single payment settling multiple debts.

---

## 2. Complete Data Model (PostgreSQL)

All operational tables include `empresa_id` for strict multi-tenant isolation.

```sql
create table empresas (
    id bigserial primary key,
    nombre varchar(150) not null,
    slug varchar(100) not null unique,
    activo boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table users (
    id bigserial primary key,
    empresa_id bigint not null references empresas(id) on delete restrict,
    name varchar(150) not null,
    email varchar(150) not null unique,
    password varchar(255) not null,
    rol varchar(20) not null default 'operador',
    activo boolean not null default true,
    remember_token varchar(100) null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
create index idx_users_empresa on users (empresa_id);

create table clientes (
    id bigserial primary key,
    empresa_id bigint not null references empresas(id) on delete restrict,
    nombre_completo varchar(180) not null,
    documento varchar(20) null,
    telefono varchar(20) null,
    notas text null,
    activo boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
create index idx_clientes_empresa_nombre on clientes (empresa_id, nombre_completo);
create index idx_clientes_empresa_doc on clientes (empresa_id, documento);

create table cliente_alias (
    id bigserial primary key,
    empresa_id bigint not null references empresas(id) on delete restrict,
    cliente_id bigint not null references clientes(id) on delete cascade,
    alias_original varchar(150) not null,
    alias_normalizado varchar(150) not null,
    origen varchar(20) not null default 'manual',
    created_by bigint null references users(id) on delete set null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint uq_cliente_alias_por_cliente unique (empresa_id, cliente_id, alias_normalizado)
);
create index idx_cliente_alias_lookup on cliente_alias (empresa_id, alias_normalizado);

create table cuentas_receptoras (
    id bigserial primary key,
    empresa_id bigint not null references empresas(id) on delete restrict,
    nombre varchar(120) not null,
    proveedor varchar(30) not null default 'yape',
    identificador varchar(60) not null,
    titular_alias_propio varchar(150) null,
    activo boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
create index idx_cuentas_empresa on cuentas_receptoras (empresa_id, activo);

create table dispositivos (
    id bigserial primary key,
    empresa_id bigint not null references empresas(id) on delete restrict,
    cuenta_receptora_id bigint not null references cuentas_receptoras(id) on delete restrict,
    nombre varchar(120) not null,
    api_key_hash char(64) not null unique,
    api_key_prefix varchar(12) not null,
    activo boolean not null default true,
    ultimo_ping_at timestamptz null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
create index idx_dispositivos_empresa on dispositivos (empresa_id, activo);

create table avisos_crudos (
    id bigserial primary key,
    empresa_id bigint not null references empresas(id) on delete restrict,
    dispositivo_id bigint not null references dispositivos(id) on delete restrict,
    cuenta_receptora_id bigint not null references cuentas_receptoras(id) on delete restrict,
    app_origen varchar(120) not null,
    titulo_raw text not null,
    cuerpo_raw text not null,
    payload_raw jsonb not null,
    hash_dedupe char(64) not null,
    estado_proceso varchar(30) not null default 'recibido',
    error_detalle text null,
    recibido_at timestamptz not null default now(),
    procesado_at timestamptz null,
    constraint uq_avisos_dedupe unique (empresa_id, hash_dedupe)
);
create index idx_avisos_estado on avisos_crudos (empresa_id, estado_proceso, recibido_at desc);

create table pagos_recibidos (
    id bigserial primary key,
    empresa_id bigint not null references empresas(id) on delete restrict,
    aviso_crudo_id bigint not null unique references avisos_crudos(id) on delete restrict,
    cuenta_receptora_id bigint not null references cuentas_receptoras(id) on delete restrict,
    proveedor varchar(30) not null default 'yape',
    pagador_raw varchar(150) null,
    pagador_normalizado varchar(150) null,
    monto_cents bigint null,
    codigo_seguridad varchar(20) null,
    fecha_pago timestamptz not null,
    estado varchar(30) not null default 'en_revision',
    motivo_revision varchar(40) null,
    deuda_id bigint null,
    resuelto_por bigint null references users(id) on delete set null,
    resuelto_at timestamptz null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
create index idx_pagos_revision on pagos_recibidos (empresa_id, estado, fecha_pago desc);
create index idx_pagos_duplicado_check on pagos_recibidos (empresa_id, cuenta_receptora_id, pagador_normalizado, monto_cents, fecha_pago desc);

create table deudas (
    id bigserial primary key,
    empresa_id bigint not null references empresas(id) on delete restrict,
    cliente_id bigint not null references clientes(id) on delete restrict,
    concepto varchar(180) not null,
    monto_cents bigint not null check (monto_cents > 0),
    vencimiento date not null,
    estado varchar(30) not null default 'pendiente',
    pago_asignado_id bigint null unique references pagos_recibidos(id) on delete set null,
    empate_pago_id bigint null references pagos_recibidos(id) on delete set null,
    pagada_at timestamptz null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
create index idx_deudas_matching on deudas (empresa_id, estado, monto_cents);
create index idx_deudas_cliente on deudas (empresa_id, cliente_id, estado);

alter table pagos_recibidos
    add constraint fk_pagos_deuda
    foreign key (deuda_id) references deudas(id) on delete set null;

create table conciliacion_historial (
    id bigserial primary key,
    empresa_id bigint not null references empresas(id) on delete restrict,
    pago_recibido_id bigint not null references pagos_recibidos(id) on delete cascade,
    deuda_id bigint null references deudas(id) on delete set null,
    usuario_id bigint null references users(id) on delete set null,
    accion varchar(40) not null,
    motivo text null,
    estado_anterior jsonb not null,
    estado_nuevo jsonb not null,
    created_at timestamptz not null default now()
);
create index idx_historial_pago on conciliacion_historial (empresa_id, pago_recibido_id, created_at desc);
```

### 2.1 Multi-Tenant Isolation
- Every operational model uses the `BelongsToEmpresa` trait, which applies a `GlobalScope` automatically filtering by the authenticated user's `empresa_id` (or the device's `empresa_id` in API/Job contexts).
- When running `ProcessAvisoCrudoJob`, the job receives `aviso_crudo_id` and explicitly sets the `empresa_id` context before querying clients, aliases, or debts.

---

## 3. Backend Architecture (Laravel)

```text
app/
├── Contracts/
│   └── PaymentNotificationParserInterface.php
├── DTOs/
│   ├── ParsedPaymentData.php
│   └── ReconciliationResult.php
├── Enums/
│   ├── AvisoEstado.php
│   ├── DeudaEstado.php
│   ├── PagoEstado.php
│   ├── MotivoRevision.php
│   └── HistorialAccion.php
├── Http/
│   ├── Controllers/
│   │   ├── Api/V1/
│   │   │   └── AvisoIngestaController.php
│   │   └── Web/
│   │       ├── DashboardController.php
│   │       ├── RevisionController.php
│   │       ├── ClienteController.php
│   │       ├── DeudaController.php
│   │       └── CuentaDispositivoController.php
│   ├── Middleware/
│   │   ├── AuthenticateDispositivo.php
│   │   └── EnsureEmpresaContext.php
│   └── Requests/
│       ├── Api/StoreAvisoRequest.php
│       ├── Web/AsignarPagoRequest.php
│       ├── Web/IgnorarPagoRequest.php
│       ├── Web/StoreClienteRequest.php
│       └── Web/StoreDeudaRequest.php
├── Jobs/
│   └── ProcessAvisoCrudoJob.php
├── Models/
│   ├── Concerns/BelongsToEmpresa.php
│   ├── Empresa.php
│   ├── User.php
│   ├── Cliente.php
│   ├── ClienteAlias.php
│   ├── CuentaReceptora.php
│   ├── Dispositivo.php
│   ├── AvisoCrudo.php
│   ├── PagoRecibido.php
│   ├── Deuda.php
│   └── ConciliacionHistorial.php
└── Services/
    ├── Parsers/
    │   ├── ParserResolver.php
    │   └── YapeNotificationParser.php
    └── Reconciliation/
        ├── AliasNormalizer.php
        ├── ReconciliationEngine.php
        └── ReviewActionService.php
```

---

## 4. Ingestion API Contract & Security

### 4.1 Endpoint
- **Method & Route:** `POST /api/v1/avisos`
- **Authentication:** `Authorization: Bearer <plain_token>`
  - The `AuthenticateDispositivo` middleware computes `hash('sha256', $token)` and looks up `dispositivos` where `activo = true`.
  - Updates `dispositivos.ultimo_ping_at = now()`.
  - Injects the device (and therefore `empresa_id` and `cuenta_receptora_id`) into the request.
- **Rate Limiting:** `throttle:60,1` per `dispositivo_id`.

### 4.2 Request Payload
```json
{
    "app_origen": "com.bcp.innovacxion.yapeapp",
    "titulo": "Confirmación de Pago",
    "cuerpo": "Adan Jur* te envió un pago por S/ 10. El cód. de seguridad es: 805",
    "timestamp_dispositivo": "2026-12-24T20:15:00-05:00"
}
```

### 4.3 Validation & Deduplication
1. Strict validation: `app_origen` (required|string|max:120), `titulo` (required|string|max:500), `cuerpo` (required|string|max:2000), `timestamp_dispositivo` (nullable|string|max:60).
2. `hash_dedupe` calculation:
   `sha256(dispositivo_id | app_origen | trim(titulo) | trim(cuerpo) | timestamp_dispositivo)`
3. **If `hash_dedupe` already exists for that `empresa_id`:**
   - No new record is created.
   - Returns `200 OK` with `{ "status": "duplicate_ignored", "aviso_id": 123 }`.
4. **If new:**
   - Inserts into `avisos_crudos` with `estado_proceso = 'recibido'`.
   - Dispatches `ProcessAvisoCrudoJob::dispatch($aviso->id)` onto the `reconciliation` Redis queue.
   - Returns `202 Accepted` with `{ "status": "queued", "aviso_id": 124 }`.

---

## 5. Yape Parser Specification

### 5.1 Confirmed Real Notification Formats
- `Adan Jur* te envió un pago por S/ 10. El cód. de seguridad es: 805`
- `Nicolle Med* te envió un pago por S/ 20. El cód. de seguridad es: 123`
- Variants with decimals: `S/ 70.50`, `S/ 1,250.00`, `S/10` (with or without a space after `S/`).
- Truncated Android variants if `[not_text_big]` was not used: `Adan Jur* te envió un pago por S/ 10. El cód...`[cite: 1]

### 5.2 Extraction Rules (`YapeNotificationParser`)
1. **Primary pattern (case-insensitive, Unicode regex):**
   - Captures `pagador_raw`: all text before `te envi[oó] un pago por` (trimmed, preserving the `*`).
   - Captures `monto`: digits with optional thousands separator and up to 2 decimal places after `S/\s*`.
   - Conversion to `monto_cents`: strips thousands commas, splits integer and decimal parts by dot, and computes `(integer * 100) + decimals` using integer arithmetic (never `float`).
   - Optional capture `codigo_seguridad`: matches `c[oó]d\.?\s*de\s*seguridad\s*es:\s*(\d{3,6})`. If the notification arrived truncated, it remains `null` without invalidating the payment.
2. **Normalization (`AliasNormalizer`):**
   - `mb_strtolower`, collapses multiple spaces into one, `trim`, strips diacritics/accents (`á -> a`, `ñ -> n`).
   - **Preserves the asterisk (`*`)** since it is Yape's structural masking signature (`Adan Jur*` -> `adan jur*`).

---

## 6. Reconciliation Engine (`ReconciliationEngine`)

Executed inside `ProcessAvisoCrudoJob` within a PostgreSQL transaction:

### Step 1: Parsing & Minimum Validation
- Resolves the parser based on `cuenta_receptora.proveedor` (`yape`).
- If `pagador_normalizado` or `monto_cents` is missing (or `monto_cents <= 0`):
  - Creates `pagos_recibidos` with `estado = 'en_revision'`, `motivo_revision = 'datos_incompletos'`.
  - Marks `avisos_crudos.estado_proceso = 'error_parseo'`. Done.

### Step 2: Transfers Between Own Accounts
- Checks whether `pagador_normalizado` matches `cuentas_receptoras.titular_alias_propio` (normalized) of any active account belonging to the same `empresa_id`.
- If it matches:
  - Creates `pagos_recibidos` with `estado = 'ignorado'`, `motivo_revision = 'transferencia_propia'`.
  - Logs to `conciliacion_historial` (`accion = 'ignorar'`). Done.

### Step 3: Protection Against Real Duplicate Payments
- Checks if another `pagos_recibidos` exists in the same `empresa_id` and `cuenta_receptora_id` with the same `pagador_normalizado` and `monto_cents` within the last **15 minutes** (excluding the same `aviso_crudo_id`).
- If found:
  - **Does not discard the payment.**
  - Creates `pagos_recibidos` with `estado = 'en_revision'`, `motivo_revision = 'posible_duplicado'`. Done.

### Step 4: Candidate Lookup by Alias & Exact Amount
- Finds all `cliente_id` entries in `cliente_alias` where `empresa_id = X` and `alias_normalizado = pago.pagador_normalizado`.
- **Case A — No client has that alias (first payment from this name):**
  - Creates `pagos_recibidos` with `estado = 'en_revision'`, `motivo_revision = 'sin_alias'`. Done.
- **Case B — Clients exist with that alias:**
  - Locks and queries `deudas` (`lockForUpdate()`) where `empresa_id = X`, `cliente_id IN (...)`, `estado = 'pendiente'`, and `monto_cents = pago.monto_cents`.
  - **Subcase B1 — Exactly 1 matching debt:**
    - Creates `pagos_recibidos` with `estado = 'auto_conciliado'`, `deuda_id = deuda.id`.
    - Updates `deuda`: `estado = 'pagada'`, `pago_asignado_id = pago.id`, `pagada_at = pago.fecha_pago`.
    - Inserts into `conciliacion_historial` (`accion = 'auto_asignar'`).
  - **Subcase B2 — 2 or more matching debts (Tie):**
    - Creates `pagos_recibidos` with `estado = 'en_revision'`, `motivo_revision = 'empate'`.
    - Updates all candidate debts to `estado = 'en_verificacion'`, `empate_pago_id = pago.id`.
    - Inserts into `conciliacion_historial` (`accion = 'marcar_en_verificacion'`).
  - **Subcase B3 — 0 debts match that exact amount:**
    - Creates `pagos_recibidos` with `estado = 'en_revision'`, `motivo_revision = 'monto_distinto'`.

### Step 5: Manual Review Actions (`ReviewActionService`)
1. **Assign (`asignarPago(pagoId, deudaId, userId, guardarAlias = true)`):**
   - Verifies inside a transaction that `pago.estado == 'en_revision'` and `deuda.estado IN ('pendiente', 'en_verificacion')`.
   - Marks `deuda`: `estado = 'pagada'`, `pago_asignado_id = pago.id`, `empate_pago_id = null`, `pagada_at = pago.fecha_pago`.
   - Releases any other debt in that company that had `empate_pago_id = pago.id`, returning it to `estado = 'pendiente'`, `empate_pago_id = null`.
   - Marks `pago`: `estado = 'asignado'`, `deuda_id = deuda.id`, `resuelto_por = userId`, `resuelto_at = now()`.
   - If `guardarAlias` and `pago.pagador_normalizado` is not null: `firstOrCreate` in `cliente_alias` with `origen = 'asignacion'`.
   - Inserts into `conciliacion_historial` (`accion = 'asignar_manual'`).
2. **Ignore (`ignorarPago(pagoId, userId, motivo)`):**
   - Releases debts with `empate_pago_id = pago.id` back to `pendiente`.
   - Marks `pago`: `estado = 'ignorado'`, `resuelto_por = userId`, `resuelto_at = now()`.
   - Inserts into `conciliacion_historial` (`accion = 'ignorar'`).
3. **Undo (`deshacerPago(pagoId, userId, motivo)`):**
   - If the payment was `asignado` or `auto_conciliado`: reverts `deuda` to `estado = 'pendiente'`, `pago_asignado_id = null`, `pagada_at = null`.
   - Reverts `pago` to `estado = 'en_revision'`, `deuda_id = null`, `resuelto_por = null`, `resuelto_at = null`.
   - Inserts into `conciliacion_historial` (`accion = 'deshacer'`).

---

## 7. User Interface Design (Detailed UI/UX)

*(Note: UI copy remains in Spanish for end users in Peru.)*

### 7.1 Visual Principles
- **High-contrast light mode:** Background `#F8FAFC`, cards `#FFFFFF`, borders `1px solid #E2E8F0`.
- **Semantic palette:**
  - Primary / Navigation: `#0F172A` (Slate 900) and accent `#0F766E` (Teal 700).
  - Paid / Reconciled: `#059669` (`bg-emerald-50 text-emerald-700 border-emerald-200`).
  - Review / Tie / In Verification: `#D97706` (`bg-amber-50 text-amber-800 border-amber-200`).
  - Overdue / Error: `#DC2626` (`bg-red-50 text-red-700 border-red-200`).
- **Typography:** `Plus Jakarta Sans` or `Inter` with mandatory `tabular-nums` on amounts (`S/ 70.00`), dates, and counters.
- **Mobile-First Responsive:** Fixed sidebar (`240px`) on desktop; fixed bottom navigation bar on mobile with 4 shortcuts (`Panel`, `Revisión` with badge counter, `Deudas`, `Clientes`).

### 7.2 Screen Specifications

#### 1. Dashboard (`/dashboard`)
- **Row 1 (4 KPIs):** Paid this month (`S/`), Pending collection (`S/`), To review (count + direct button to Inbox if > 0), Reconciled today (`S/`).
- **Row 2 (Breakdown by Receiving Account):** Cards per account (e.g., *Yape Principal*, *Yape Secundario*) showing today's total, monthly total, and transaction count.
- **Row 3 (Device Health):** Compact list with green/amber/red status indicator based on `ultimo_ping_at` (e.g., *"Moto G - Yape 1 · Active 4 min ago"*).

#### 2. Review Inbox (`/revision`) — *1-to-2-Click Workflow*
- **Tabs:** `Por revisar (N)` | `Resueltos hoy` (for quick undo).
- **Triage Card (per pending payment):**
  - **Header:** Large amount (`text-2xl font-bold tabular-nums`), reason badge (`Sin alias`, `Empate`, `Monto distinto`, `Posible duplicado`), raw Yape sender name (`Adan Jur*`), receiving account, and exact time (`20:15 · Hoy`).
  - **Quick Action Area:**
    - *If Tie:* Displays conflicting debts directly as selectable rows with a 1-click **Asignar** button.
    - *If No Alias / Different Amount:* Displays a `Combobox` (`Command` from shadcn/ui) pre-filtered first by pending debts with the exact same amount, then searchable by name/DNI. Select + click **Asignar** (2 clicks).
  - **Checked by default:** `[x] Guardar "adan jur*" como alias de este cliente`.
  - **Secondary action:** Subtle **Ignorar** button (with quick reason picker: *Pago externo*, *Transferencia propia*, *Duplicado*).
  - **Feedback:** Upon assigning or ignoring, the card animates out and an 8-second *Toast* appears with an immediate **Deshacer** button.

#### 3. Clients & Aliases (`/clientes`)
- Instant search by name, document ID, or alias (`adan jur*`).
- Clicking a client opens a side `Sheet` containing:
  - Editable basic info.
  - **Payer Aliases:** badge/chip list (`adan jur*`, `maria lop*`) with `+ Agregar alias` and delete actions.
  - Summary of pending and paid debts.

#### 4. Debts (`/deudas`)
- Pill filters: `Todas`, `Pendientes`, `En verificación`, `Pagadas`, `Vencidas`.
- Clean table on desktop / cards on mobile with overdue dates highlighted in red.
- **Nueva deuda** button (modal with client selector, concept, amount in soles converted to cents on backend, and due date).

#### 5. Accounts & Devices (`/configuracion/cuentas`)
- Create/edit receiving accounts (including `titular_alias_propio` to ignore self-transfers).
- Register devices linked to an account: upon creation, the **Bearer Token** is shown once with a copy button and a ready-to-paste MacroDroid snippet.

---

## 8. Automated Test Matrix (Pest / PHPUnit)

### 8.1 Parser Unit Tests (`YapeNotificationParserTest`)
1. Correctly parses `Adan Jur* te envió un pago por S/ 10. El cód. de seguridad es: 805` -> `pagador_normalizado = 'adan jur*'`, `monto_cents = 1000`, `codigo_seguridad = '805'`.
2. Correctly parses `Nicolle Med* te envió un pago por S/ 20. El c...` (truncated) -> `pagador_normalizado = 'nicolle med*'`, `monto_cents = 2000`, `codigo_seguridad = null`.
3. Parses amounts with decimals and thousands (`S/ 70.50` -> `7050`, `S/ 1,250.90` -> `125090`).
4. Returns incomplete result if the text is promotional or lacks a valid amount.

### 8.2 Reconciliation Rule Tests (`ReconciliationEngineTest`)
1. **Exact unique match:** 1 pending debt with exact alias and amount -> debt `pagada`, payment `auto_conciliado`, audit log created.
2. **First payment (no alias):** Unregistered alias -> payment `en_revision` (`sin_alias`), no debt modified.
3. **Tie:** 2 pending debts with same alias and amount -> both debts become `en_verificacion`, payment `en_revision` (`empate`).
4. **Different amount:** Alias exists, debt is S/ 70.00, payment is S/ 65.00 -> payment `en_revision` (`monto_distinto`).
5. **MacroDroid retry:** Same `hash_dedupe` sent twice -> API returns `200`, only 1 `aviso_crudo` and 1 `pago_recibido` exist.
6. **Two real identical payments:** Different timestamp/hash, same payer and amount within 15 min -> second payment is **not discarded** and goes to `en_revision` (`posible_duplicado`).
7. **Self-transfer:** Payer matches `titular_alias_propio` -> payment `ignorado` (`transferencia_propia`).
8. **Manual assignment + alias learning:** Assigning a `sin_alias` payment marks the debt `pagada`, creates the `cliente_alias` record, and logs history.
9. **Tie resolution:** Assigning 1 of 2 `en_verificacion` debts marks the chosen one `pagada` and returns the other to `pendiente`.
10. **Undo:** Reverts debt to `pendiente`, payment to `en_revision`, and appends a new `conciliacion_historial` entry.
11. **Multi-tenant isolation:** A payment from Company A can never match or view debts from Company B.

---

## 9. MacroDroid Setup & `curl` Testing

### 9.1 MacroDroid Setup (Android)
1. Create a new Macro: `CRM Cobros - Yape`.
2. **Trigger:** `Notification` -> `Notification Received` -> `Select Application`: check only **Yape** -> Text Content: `Contains` -> `te envió un pago por S/`.
3. **Action:** `Web` -> `HTTP Request`:
   - **Method:** `POST`
   - **URL:** `https://your-domain.com/api/v1/avisos`
   - **Content-Type:** `application/json`
   - **Headers:**
     - `Authorization`: `Bearer YOUR_DEVICE_API_KEY`
     - `Accept`: `application/json`
   - **Body:**
```json
{
    "app_origen": "[not_app_package]",
    "titulo": "[not_title]",
    "cuerpo": "[not_text_big]",
    "timestamp_dispositivo": "[year]-[month_digit]-[dayofmonth]T[hour]:[minute]:[second]-05:00"
}
```
4. **Recommended Android settings:** Disable battery optimization for both MacroDroid and Yape, and grant Notification Access permission.

### 9.2 Simulated `curl` Tests

**Valid payment (real notification):**
```bash
curl -X POST [https://your-domain.com/api/v1/avisos](https://your-domain.com/api/v1/avisos) \
  -H "Authorization: Bearer dev_token_12345" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json" \
  -d '{
    "app_origen": "com.bcp.innovacxion.yapeapp",
    "titulo": "Confirmación de Pago",
    "cuerpo": "Adan Jur* te envió un pago por S/ 10. El cód. de seguridad es: 805",
    "timestamp_dispositivo": "2026-12-24T20:15:00-05:00"
  }'
```

**Second real payment from the same client (must route to review as `posible_duplicado`):**
```bash
curl -X POST [https://your-domain.com/api/v1/avisos](https://your-domain.com/api/v1/avisos) \
  -H "Authorization: Bearer dev_token_12345" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json" \
  -d '{
    "app_origen": "com.bcp.innovacxion.yapeapp",
    "titulo": "Confirmación de Pago",
    "cuerpo": "Adan Jur* te envió un pago por S/ 10. El cód. de seguridad es: 912",
    "timestamp_dispositivo": "2026-12-24T20:17:00-05:00"
  }'
```

---

## 10. Delivery Plan by Blocks (Full Files)

- **Block 1 — Database & Core Domain:** PostgreSQL migrations, PHP Enums, `BelongsToEmpresa` trait, Eloquent models, and `DatabaseSeeder` with realistic test data.
- **Block 2 — Ingestion, Parser & Redis Queue:** `PaymentNotificationParserInterface`, `YapeNotificationParser`, `ParserResolver`, `AuthenticateDispositivo`, `StoreAvisoRequest`, `AvisoIngestaController`, and `ProcessAvisoCrudoJob`.
- **Block 3 — Reconciliation Engine & Test Suite:** `AliasNormalizer`, `ReconciliationEngine`, `ReviewActionService`, web routes/controllers, and full automated test suite.
- **Block 4 — Frontend UI (Inertia + React + TS):** Responsive layout (desktop sidebar + mobile bottom nav), Dashboard, 1-to-2-click Review Inbox, Clients/Aliases, Debts, and Accounts/Devices.
