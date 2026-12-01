# Roadmap de facturacion-ia

Documento vivo con **qué hay que construir, en qué estado está y qué decisiones se han tomado (y por qué)**.

- El orquestador lo lee antes de planificar y lo actualiza al terminar cada tarea.
- Leyenda: ✅ hecho · 🟡 en curso · ⏳ pendiente.

---

## 1. Enunciado de la prueba técnica

Crear un proyecto en **Next.js con Claude Code** que trabaje con **3 agentes**:

1. **Orquestador:** el agente principal, con su `CLAUDE.md`, que reparte el trabajo.
2. **Develop:** un subagente que programa, con su propio `.md` sobre cómo programar.
3. **Testing:** un subagente con un `.md` de **DIRECTRICES** que Develop tiene que cumplir. Testing revisa lo que hace Develop y le devuelve los fallos hasta que todo pasa.

Requisitos:

- Base de datos gratuita: **Supabase**.
- Publicada gratis en **Vercel**, con una URL de producción **pública**. Deployment Protection (Vercel Authentication) desactivada: debe abrirse en una ventana de incógnito sin pedir login.
- Solo **planes gratuitos**.
- **No subir claves de API al repositorio.**
- Login opcional. Si lo hay, hay que facilitar las credenciales a los evaluadores. Se ha resuelto con una cuenta demo de un clic, sin credenciales.

| Requisito | Estado | Dónde |
|---|---|---|
| Orquestador con `CLAUDE.md` | ✅ | `CLAUDE.md` (sección 5) |
| Subagente Develop | ✅ | `.claude/agents/develop.md` |
| Subagente Testing con DIRECTRICES | ✅ | `.claude/agents/testing.md` (D1–D24) |
| Supabase (gratis) | ✅ | Proyecto en `eu-north-1`, esquema en `supabase/migrations/` |
| Vercel (gratis, público) | ✅ | Funciones en `arn1`; protección desactivada y comprobado en incógnito |
| Sin claves en el repo | ✅ | `.env*` ignorado; solo se versiona `.env.example` |

---

## 2. Features del MVP

### Feature 1 · Acceso con cuenta demo efímera ✅
**Qué:** el botón "Probar la demo" crea un **usuario anónimo** de Supabase (`signInAnonymously()`) con datos de ejemplo. Al pulsar "Salir" se borra. Si quiere volver a probar, se crea otro usuario. **No hay login con email.**

- ✅ **1.1 CLI de Supabase:** `supabase` como dependencia de desarrollo, `supabase init` y `link` al proyecto. Anonymous sign-ins activados en el panel. "Confirm email" se deja activado a propósito (ver la decisión D-A3).
- ✅ **1.2 Migración `demo_access`:**
  - `set_updated_at()` y la tabla `business_profiles`, con RLS;
  - `seed_demo_data()` (security invoker) y `delete_my_demo_account()` (security definer);
  - tarea de pg_cron `limpiar-usuarios-demo`, que cada hora borra los usuarios anónimos de más de 24 h.
  - Ya **aplicada** en remoto. Scripts `npm run migration` y `npm run migration-list`.
- ✅ **Stash "feature acceso: tipos de BD…" aplicado** (`git stash pop`): `src/types/database.ts` y los clientes de Supabase tipados con `<Database>`.
- ✅ **1.3 Server Actions** (`src/lib/auth/actions.ts`, tipo del estado en `src/lib/auth/types.ts`). Aprobado por `testing` en la vuelta 1:
  - `startDemo(prevState, formData)`, para `useActionState`: si ya hay usuario → `/dashboard` (doble clic); `signInAnonymously()` → `rpc('seed_demo_data')` → `redirect('/dashboard')`. Con un 429 (`status === 429` o `code === 'over_request_rate_limit'`), un mensaje amable en español. Si falla el seed, limpia (borra la cuenta + `signOut`) y devuelve un error.
  - `endDemo()`: `requireUser()` → `rpc('delete_my_demo_account')` → `signOut({ scope: 'local' })` → `redirect('/')`. Si el borrado falla, cierra la sesión igualmente (el cron la limpia en 24 h).
  - `src/lib/auth/session.ts` (sin `"use server"`, para no exponerlo como endpoint) → `requireUser()`: usa `auth.getUser()`, no `getClaims()`, porque detecta usuarios ya borrados. Si no hay usuario, redirige a `/`. Lo reutilizarán **todas** las Server Actions.
- ✅ **1.4 Proxy** (`src/lib/supabase/proxy.ts`). Aprobado por `testing` (vuelta 1, más una vuelta 2 de mejoras pedida por el usuario). `getClaims()` en cada petición y después:
  - sin sesión y en una ruta privada → `/`;
  - con sesión y en `/` → `/dashboard`, pero solo si `getUser()` lo confirma. Si el usuario ya no existe, `signOut({ scope: 'local' })` y se muestra `/` (evita el bucle `/` ↔ `/dashboard`, ver D-A9). Ante un fallo de red no se borra la sesión.
  - `setAll` no crea una respuesta en cada llamada: acumula las cookies (un Map por nombre) y las cabeceras anti-caché de `@supabase/ssr`, y la respuesta (`next` o `redirect`) se construye una sola vez al final.
    - **Por qué:** `@supabase/ssr` solo envía las cabeceras en la primera llamada a `setAll` y no repite cookies ya escritas en `request.cookies`, así que con una respuesta nueva por llamada se perdían.
  - Ruta pública: solo `/`.
  - Solo se redirigen peticiones GET/HEAD (ver D-A10).
  - Pendiente: probar con una sesión real al terminar la 1.5. Excluir del `matcher` `robots.txt`, `sitemap.xml`, etc. cuando existan.
- ✅ **1.5 Interfaz mínima** (aprobada por `testing` en la vuelta 1; falta la verificación manual de abajo). Build: `○ /` (estática) y `◐ /dashboard` (PPR). Solo los botones son componentes cliente (`src/components/auth/`). Observaciones para el panel definitivo: registrar el `code` si falla la lectura del perfil; el banner no necesita `role="status"`; los SVG de la plantilla en `public/` ya no se usan.
  - **Portada `src/app/page.tsx`:**
    - qué es la app;
    - botón "Probar la demo" (`<form action={startDemo}>`), con estado de carga y mensaje de error mediante `useActionState` (ver D-A7);
    - aviso: "Se crea una cuenta temporal con datos ficticios que se borra al salir o en 24 h".
  - **`src/app/dashboard/page.tsx` provisional:**
    - cabecera con el nombre del perfil demo y el botón "Salir";
    - banner de modo demo;
    - la sesión y el perfil se leen dentro de un `<Suspense>`.
- **Verificación de la feature:**
  - clic → `/dashboard` con "Demo Consulting S.L." y un usuario anónimo nuevo en Supabase;
  - `/dashboard` en incógnito → redirige a `/`;
  - "Salir" → el usuario y su perfil desaparecen;
  - dos ventanas → cada una ve solo sus datos;
  - repetir en la URL de producción.

### Feature 2 · Clientes ✅
- Alta, edición, listado y búsqueda (nombre, NIF/CIF, email). **Sin borrado** en el MVP (ver D-B11).
- Campos: nombre, NIF/CIF (`tax_id`) y dirección obligatorios; email y teléfono opcionales (ver D-B12).
- Ampliar `seed_demo_data()` con unos 5 clientes de ejemplo.
- ✅ **2.1 Migración `clients`** (`20261125130237_clients.sql`) + ampliar `seed_demo_data()` con 5 clientes. Aprobada por `testing`, que la ensayó en un Postgres local desechable (RLS, sin delete/truncate, cascade y seed idempotente). ✅ Aplicada en remoto. Nota: los dos CIF de ejemplo (`B76543219`, `B87654328`) tienen el dígito de control mal calculado; se mantienen por decisión del usuario, ya que D-B12 no lo comprueba. Si algún día se valida, habrá que corregirlos en una migración nueva. Pendiente: regenerar los tipos (se hace al empezar la 2.2).
- ✅ **2.2 Dominio** (aprobada por `testing` en la vuelta 1):
  - tipos regenerados con el nuevo script `npm run types`;
  - Zod 4.6.7 y Vitest 4.1.12 (`vitest.config.mts`, `npm test`);
  - `src/lib/domain/tax-id.ts`: `normalizeTaxId` e `isValidSpanishTaxIdFormat` (NIF, NIE y CIF; letra final entre las 23 de control, sin calcularla);
  - `src/lib/domain/client.ts`: `clientInputSchema` (trim, `""` → `null` en email/teléfono, mensajes en español, descarta claves extra);
  - 92 tests.
  - Nota: Vitest 5 exige `@types/node` ≥22 (el proyecto tiene ^20). Instalar Vitest con npm 10.9 falla (`edgesOut`); se instaló con `npx npm@11`, y el lock es reproducible con `npm ci` de npm 10 (comprobado).
  - Mejora posible: un DNI sin el cero inicial (`1234567L`) se rechaza; se podría rellenar con ceros o explicarlo en el mensaje.
- ✅ **2.3 Server Actions** `createClientAction` y `updateClientAction` (`src/lib/clients/actions.ts`, tipos en `types.ts`). Aprobada por `testing` en la vuelta 1.
  - `requireUser()` primero, Zod antes de la BD y sin `user_id` (lo pone `default auth.uid()`).
  - NIF duplicado → error `23505` en el campo `tax_id`, sin `select` previo.
  - Devuelven `values` en cada error, porque React 19 resetea el formulario tras la acción.
  - Edición con `.bind(null, id)`: el id se valida como UUID (`.bind` no cifra) y 0 filas → "Cliente no encontrado".
  - `revalidatePath("/clientes", "layout")` antes del `redirect`, para invalidar la caché de atrás/adelante del router (ver D-C6).
  - Para la 2.4: el estado inicial del formulario de edición se construye desde la fila (`null` → `""`). Si se añade otro `unique` a `clients`, comprobar el nombre de la constraint en el `23505`.
- ✅ **2.4 Interfaz** (aprobada por `testing` en la vuelta 1; falta la verificación manual):
  - route group `src/app/(app)/` con un layout común (banner, cabecera con perfil + Salir y menú Panel · Clientes con enlace activo); `/dashboard` se ha movido dentro sin cambiar la URL (ver D-C7);
  - `/clientes`: búsqueda con `next/form` (GET `?q=`), tabla en escritorio y tarjetas en móvil, y estados vacío, sin resultados y error;
  - `/clientes/nuevo` y `/clientes/[id]/editar` con un `ClientForm` compartido; UUID validado antes de consultar y `notFound()` con `(app)/not-found.tsx` en español (con PPR la respuesta sale con 200 + `noindex`);
  - búsqueda segura en `src/lib/domain/client-search.ts` (37 tests): `.or()` de postgrest-js no escapa nada, así que primero se escapan los comodines de LIKE y después se entrecomilla al estilo PostgREST; `*` se cambia por `_`. `testing` lo probó con 20.016 cadenas sin ninguna inyección.
  - Mejoras posibles: test de `clientFormStateFromRow`; constante de longitud del `tax_id` en el dominio.
- ✅ **Corrección de la 2.4: formularios con datos viejos por `<Activity>`** (ver D-C8). Bug encontrado por el usuario: al editar varias veces, el formulario mezclaba valores viejos y nuevos.
  - Edición: `key={id:updated_at}` en `ClientForm`.
  - Segundo bug del usuario: un NIF erróneo, "Cancelar" y al volver seguía el valor erróneo. Se cambia a descartar siempre lo no guardado al salir (ver D-C8).

### Feature 3 · Presupuestos ✅
- **Líneas:** descripción, cantidad, precio unitario y tipo de IVA (21/10/4/0 %). IRPF opcional (`irpf_rate`, 0 = sin retención).
- **Estados:** borrador → enviado → aceptado / rechazado.
- **Totales** calculados por `src/lib/domain/` (con tests) y guardados en la cabecera.
- **Numeración simple** `P-2026-0001`, asignada al crear. Usa una tabla genérica `document_counters` que reutilizarán las facturas (ver D-B14). Aquí los huecos no importan legalmente.
- **"Convertir en factura"** pasa a la Feature 4, porque necesita la tabla de facturas.
- ✅ **3.1 Dominio de importes** (aprobada por `testing`; después simplificada a cantidades con 2 decimales; 338 tests en total):
  - `money.ts`: `parseDecimalToHundredths` (texto → centésimas sin float; una sola escala, `DECIMAL_PLACES = 2`, para dinero, cantidad e IRPF), `divideRoundHalfUp` con bigint, `toDecimalString` (para `numeric`) y `formatCents` ("1.234,56 €");
  - `quote-totals.ts`: `computeQuoteTotals` (bases, `vat_breakdown` 21/10/4/0, subtotal, `vat_total`, `irpf_total` y total), con comprobación de rango de `numeric(12,2)`;
  - `quote.ts`: `quoteInputSchema` (errores `lines.N.campo`) y `quoteFormDataToInput` (FormData `lines[i][campo]`);
  - `quote-status.ts`: transiciones, `isEditable`/`isDeletable` y etiquetas.
  - Para la 3.3/3.4: supabase-js devuelve `numeric` como número JSON → pasarlo por `String()` + el parser; "1.234" se rechaza por tener 3 decimales (no hay separador de miles); `computeQuoteTotals` lanza con datos inválidos (en vivo, calcular solo lo válido).
  - Endurecimientos posibles (no aplicados): limitar la longitud del texto numérico antes de `BigInt` y los dígitos del índice de línea.
- ✅ **3.2 Migración** `20261126155847_quotes.sql` (aprobada por `testing`, que la ensayó en un Postgres local con concurrencia, aislamiento y cascade; aplicada en remoto):
  - `document_counters`: sin acceso directo (RLS sin políticas + `revoke`); solo `private.next_document_number()` (security definer). Está en el esquema `private` para que PostgREST no la exponga y nadie pueda quemar números (ver D-B20);
  - `quotes`: FK compuesta con `clients` (`on delete no action`, compatible con la cascada del usuario), checks de coherencia de totales y delete solo en `draft`;
  - `quote_lines`: RLS vía el padre; insert/delete solo con el padre en `draft`; update/truncate revocados;
  - `save_quote()` invoker. Errores: `P0001` `not_authenticated` / `quote_lines_required` (0 o más de 100 líneas) / `quote_not_editable`, y `23503` con un cliente ajeno;
  - seed: P-0001 aceptado (1.678,24 €), P-0002 enviado (1.376,92 €) y P-0003 borrador (452,39 €); totales verificados con `computeQuoteTotals`.
  - Mejora posible: un trigger que valide las transiciones y congele la cabecera fuera de `draft` (hoy un usuario puede saltárselas por la API directa en sus propios presupuestos; sin efecto legal). Será el mismo patrón que el bloqueo de facturas de la Feature 4.
  - Para la 3.3: enviar siempre 2 decimales (`toDecimalString`), porque `numeric` redondearía en silencio.
- ✅ **3.3 Server Actions** (`src/lib/quotes/actions.ts`, aprobada por `testing` en la vuelta 1; 380 tests):
  - `createQuoteAction` y `updateQuoteAction(id, …)`: Zod → `computeQuoteTotals` (siempre en el servidor) → `rpc save_quote` con los importes como texto de 2 decimales → `revalidatePath` + `redirect('/presupuestos/<id>')`;
  - `changeQuoteStatusAction(id, to, …)` y `deleteQuoteAction(id, …)` para `useActionState`, con concurrencia optimista (`.eq('status', actual)`). Al cambiar de estado solo se revalida (sin redirect); al borrar se redirige al listado;
  - errores traducidos: FK `23503` → campo cliente; `quote_lines_required`, `quote_not_editable`, `not_authenticated` → `redirect('/')`;
  - `src/lib/domain/quote-form.ts`: valores del formulario como texto, errores por línea y `numeric` → texto sin float (`String()` + parser).
  - El cast en `callSaveQuote` está justificado: los tipos generados marcan los `numeric` como `number` y no admiten null. `testing` comprobó los 11 parámetros a mano contra el SQL. Mejora posible: una aserción de tipo de las claves, o `default null` en una migración futura.
  - Para la 3.4: poner la fecha de hoy por defecto; pintar al menos una línea si llega `lines: []`.
- ✅ **3.4a Listado y ficha** (commit `7a2db80`; aprobada por `testing`):
  - `/presupuestos` (tarjetas en móvil, tabla desde `md`) y `/presupuestos/[id]` (cabecera, líneas, resumen y botones de estado según `nextStatuses()`);
  - el desglose de IVA por tipo no se guarda: lo recalcula `buildQuoteSummary` con `computeQuoteTotals`; si no cuadra con `vat_total`, se muestra lo guardado;
  - `parseQuoteStatus` al leer: un estado fuera del `check` es dato corrupto → error (sin rama "estado desconocido" en la UI; ver D-B21);
  - `date.ts`: `formatIsoDate` (DD/MM/AAAA) e `isoDateInTimeZone` ("hoy" en `Europe/Madrid`).
- ✅ **3.4b Editor** (commit `9cf5912`; aprobada por `testing`):
  - `/presupuestos/nuevo` y `/presupuestos/[id]/editar` (solo borradores; si no, aviso con enlace a la ficha);
  - `src/components/quotes/quote-form/` dividido por responsabilidad (director, hook `use-quote-editor` con reducer testeado, cabecera, líneas, fila, resumen en vivo y resumen de errores);
  - envío con `preventDefault` + `startTransition(formAction)` para evitar el reseteo de formularios de React 19 (ver D-B22);
  - totales en vivo con `computeLiveQuoteTotals` (solo líneas válidas, nunca lanza); el servidor recalcula siempre;
  - IRPF 0/7/15 % en la UI más el valor guardado si es otro (`buildIrpfRateOptions`).
- ✅ **3.4c Modal de confirmación de borrado** (aprobada por `testing`): `src/components/ui/confirm-dialog.tsx`, genérico sobre `<dialog>` nativo, reutilizable en facturas. Sustituye a `window.confirm` (decisión del usuario).
- **Mejoras posibles (no aplicadas):**
  - `src/app/(app)/error.tsx` en español con "Reintentar" (hoy un error muestra la pantalla genérica de Next, en inglés, sin datos técnicos);
  - `not-found.tsx` de `(app)` genérico (hoy dice siempre "Volver a clientes");
  - editor: campos `readOnly` mientras se guarda y foco al resumen de errores tras un fallo del servidor;
  - modal: ignorar el arrastre que empieza dentro y termina en el fondo; blindar el respaldo de `showModal()` con `isConnected`;
  - trigger en BD que valide transiciones y congele la cabecera fuera de `draft` (ver 3.2);
  - e2e del flujo crear/editar/borrar cuando haya Playwright (Feature 9).

### Feature 4 · Facturas ✅
- **Numeración correlativa por serie y año** (`2026-0001`), **sin huecos**: la función de Postgres `issue_invoice(id)` (ver D-B1).
- **Estados guardados:** `draft | issued | paid`. **"Vencida" se calcula:** `issued` y `due_date < hoy` (ver D-B4).
- **Bloqueo de edición** una vez emitida, con triggers en la BD (ver D-B3).
- Al emitir se copian los datos del cliente en `client_snapshot jsonb` (ver D-B5).
- **Fecha de emisión = hoy**, la pone `issue_invoice()` (D-B23). **Vencimiento** = emisión + plazo en días guardado en el borrador (D-B24).
- **Desde cero o desde un presupuesto aceptado**, con una sola factura por presupuesto y el aviso "Facturación parcial: próximamente" (D-B25). "Cobrada" no se puede deshacer (D-B26).
- **Subtareas:** ✅ 4.1 dominio · ✅ 4.2 migración (D-B27 a D-B32; aplicada en remoto, commit `5c2fd75`) · ✅ 4.3 Server Actions · ✅ 4.4 interfaz (✅ 4.4a refactor del editor · ✅ 4.4b listado, ficha y botones · ✅ 4.4c editor y "Crear factura" desde presupuesto). Verificada a mano por el usuario (commit `3f70bdc`).
- ✅ **4.1a Refactor: lo común a `document-*`** (aprobada por `testing` en la vuelta 1; 490 tests, antes 454):
  - `document-totals` (`computeDocumentTotals`, `VAT_RATES`…), `document-lines` (Zod: `documentLineSchema`, `documentLinesField(messages)`, `irpfRateField`, `notesField`, `addAmountRangeIssues`, `formDataToDocumentLines`), `document-form` (valores de línea, `groupDocumentIssues(issues, n, headerFields)`, `rawLinesToFormValues`, `storedLinesToFormValues`), `document-irpf`, `document-live-totals` (entrada `{ irpf_rate, lines }`) y `document-summary`;
  - los mensajes que nombran el documento se pasan al construir el esquema (`QUOTE_MESSAGES` en `quote.ts`); `quote-*` solo conserva la cabecera, los estados y el esquema compuesto;
  - el texto del `RangeError` interno de los totales dice ahora "documento" (nunca llega a la UI, verificado por `testing`);
  - mejoras posibles: unificar `LINE_FIELDS` (privado en `document-lines`) con `DOCUMENT_LINE_FIELDS`; construir `LINES_REQUIRED_MESSAGE` de `actions.ts` con `DOCUMENT_LINES_MIN/MAX`; quitar los `export` que nadie usa (`DocumentLineInput`, `DOCUMENT_LINES_MIN`, `LiveDocumentSummary`) si las facturas tampoco los necesitan.
- ✅ **4.1b Dominio de facturas** (aprobada por `testing` en la vuelta 1; 644 tests, también con `TZ=America/New_York` y `TZ=Pacific/Kiritimati`):
  - `invoice-status.ts`: `draft → issued → paid` con nombres con prefijo (`canTransitionInvoice`, `isInvoiceEditable`…), `isOverdue(status, dueDate, hoy)` (pura; vence hoy = no vencida) e `invoiceDisplayStatus` con "Vencida";
  - `date.ts`: `isValidIsoDate` y `addDaysToIsoDate` (medianoche UTC con `setUTCFullYear`, sin depender del huso);
  - `invoice.ts`: plazo 0–120 (`paymentTermsDaysField`, texto → entero), `INVOICE_MESSAGES`, `invoiceInputSchema`, `invoiceFormDataToInput` y `dueDateFromTerms`;
  - `invoice-form.ts`: el análogo de `quote-form.ts`;
  - `invoice-from-quote.ts`: `canConvertToInvoice` y `quoteToInvoiceDraft`, que devuelve `InvoiceInput & { quote_id }` (mismo camino de totales que el formulario). Un presupuesto no aceptado devuelve `{ ok: false, error: "quote_not_accepted" }`; un dato corrupto lanza.
  - **Para la 4.2:** `check (payment_terms_days between 0 and 120)`; `due_date = issue_date + payment_terms_days` en `issue_invoice()`; `save_invoice()` exige entre 1 y 100 líneas, como `save_quote()`.
  - **Para la 4.3:** la conversión no revalida, y un usuario puede dejar su propio presupuesto con 0 o más de 100 líneas o descripciones vacías mediante PostgREST antes de aceptarlo. La acción debe comprobar el borrador (líneas y `findAmountRangeIssue`) antes de guardar; traducir `quote_not_accepted` y el `unique (quote_id)` ("Este presupuesto ya tiene factura").
  - **Para la 4.4:** "hoy sería…" = `dueDateFromTerms(isoDateInTimeZone(new Date(), BUSINESS_TIME_ZONE), plazo)`, solo con un plazo válido.
- ✅ **4.3 Server Actions** (aprobada por `testing` en la vuelta 1; 678 tests, antes 644). Tipos regenerados con las facturas:
  - `src/lib/invoices/actions.ts`: `createInvoiceAction`, `updateInvoiceAction`, `createInvoiceFromQuoteAction`, `issueInvoiceAction`, `markInvoicePaidAction` y `deleteInvoiceAction`. Las de botón tienen la firma `(id, _prev, _fd)` para usarlas con `.bind` + `useActionState`. `src/lib/invoices/types.ts` contiene los estados e `invoiceFormStateFromRows`;
  - `domain/invoice-errors.ts`: `classifyInvoiceError` traduce los 12 códigos P0001, el 23505 de `invoices_quote_id_key` (→ "ya tiene factura") y el 23503 de `invoices_client_id_user_id_fkey`; un error desconocido muestra un mensaje genérico;
  - `validateInvoiceDraft` (en `invoice-from-quote.ts`) revalida el borrador convertido con `invoiceInputSchema` antes de guardarlo;
  - emitir y cobrar llaman al RPC sin lectura previa; borrar lee el estado y hace el delete con `.eq("status","draft")`;
  - **Para la 4.4:** las rutas son `/facturas` y `/facturas/[id]`; "Completa los datos de tu empresa antes de emitir" va sin enlace (no hay página de perfil);
  - mejoras posibles: distinguir "no existe" de "ya emitida" en `update` (también pasa en presupuestos); que `quotes/actions.ts` use un clasificador como `invoice-errors` (o uno genérico `document-errors`).
- ✅ **4.4a Editor compartido** (D-B33; aprobada por `testing` en la vuelta 1; 679 tests, antes 678). El HTML de `QuoteForm` es idéntico byte a byte al de `HEAD` en 5 estados, comprobado por `develop` y por `testing` por separado:
  - `src/components/documents/document-form/`: `DocumentForm<Field>` recibe `action`, `initialState`, `headerFields`, `headerFieldLabels`, `messages {totalTooLarge}`, `submitLabel`, `cancelHref` y `renderHeader(props)`. Incluye además `use-document-editor` (reducer), líneas, fila, resumen en vivo, resumen de errores y `header-fields.tsx` (`headerFieldProps`, `HeaderFieldError`, `IrpfRateField`, `NotesField`);
  - `document-form.tsx` no lleva `"use client"` (recibe una render prop): el límite de cliente es el wrapper de cada documento;
  - en `quotes/quote-form/` quedan `quote-form.tsx` (wrapper fino) y `quote-header-fields.tsx`;
  - **Para la 4.4c:** `invoice-form.tsx` (`"use client"`), igual que `quote-form.tsx`, con `INVOICE_HEADER_FIELDS` y un `InvoiceHeaderFields` (cliente + plazo) que compone `IrpfRateField`/`NotesField`; se puede reutilizar `QuoteFormSkeleton`, que no nombra el documento;
  - mejoras posibles: `DOCUMENT_SHARED_HEADER_FIELDS` solo sirve para derivar el tipo; unificar el nombre del genérico (`Field`/`HeaderField`).
- ✅ **4.4c Editor y "Crear factura"** (aprobada por `testing` en la vuelta 1; 720 tests, antes 704):
  - `/facturas/nuevo` y `/facturas/[id]/editar`: el formulario solo aparece en borradores; en otro estado se muestra un aviso con enlace a la ficha. `components/invoices/invoice-form/` (wrapper de `DocumentForm` y cabecera con cliente, plazo, IRPF y notas). "Nueva factura" en el listado y "Editar" en los borradores;
  - pista "Si la emites hoy, vencerá el…": `dueDateHintFromTermsText` (dominio, reutiliza `paymentTermsDaysField`). La fecha de hoy se calcula en el servidor (Madrid, dentro de Suspense) y se pasa como prop, sin `new Date()` en el cliente para evitar diferencias de hidratación;
  - ficha de un presupuesto aceptado: "Crear factura" (`create-invoice-button.tsx`, sin confirmación porque crea un borrador) o "Ver factura", y el aviso "Facturación parcial: próximamente";
  - mejoras posibles: mover `QuoteFormSkeleton` a `components/documents/`; matizar el aviso de `editar` para las cobradas; la pista no se actualiza si la página sigue abierta pasada la medianoche (al emitir manda `issue_invoice()`).
- **Rutas centralizadas · descartada por el usuario** (las rutas siguen escritas a mano, como en el resto de la app): hay unas 30 rutas escritas a mano (`QUOTES_PATH` está duplicada en dos actions, y hay `href` en páginas, `layout.tsx` y el proxy). Propuesta: `typedRoutes: true` (estable en Next 16; el build falla si un `<Link>` apunta a una ruta que no existe) más un módulo `src/lib/routes.ts` para `revalidatePath`/`redirect` y las URLs dinámicas.
- ✅ **4.4b Listado, ficha y botones** (aprobada por `testing` en la vuelta 1; 704 tests, antes 679):
  - `/facturas` (tarjetas en móvil y tabla desde `md`): el orden se hace en SQL (`issue_date desc nulls first`, luego `number`, luego `created_at`), así que los borradores salen primero porque `invoices_issued_fields_check` deja `issue_date` en null solo en los borradores; "Vencida" usa `invoiceDisplayStatus` con la fecha de hoy en hora de Madrid;
  - `/facturas/[id]`: el borrador muestra el plazo y la nota de "se asignan al emitir"; las emitidas y cobradas muestran las fechas y el cliente del snapshot; si hay presupuesto de origen, enlaza a él (join `quotes(number)`);
  - `domain/invoice-client.ts`: `invoiceClientForDisplay` (borrador → cliente actual; emitida o cobrada → `client_snapshot` validado con Zod, con error si está corrupto, D-B21) y `formatPaymentTermsDays`;
  - `components/invoices/`: `InvoiceStatusBadge` e `InvoiceActions` (Emitir, Marcar como cobrada y Borrar, con `ConfirmDialog`; `key={status}` para que se monte de nuevo tras el cambio). Los botones dependen del estado guardado, así que una vencida muestra "Marcar como cobrada". "Facturas" está en la navegación;
  - mejoras posibles: extraer a `components/documents/` lo duplicado con presupuestos (badge, `ConfirmActionButton`, tabla de líneas, resumen); mover el foco al `h1` después de emitir o cobrar; `overflow-x-auto` en la navegación (a 360 px cabe muy justa); `error.tsx` en `(app)`; no pedir el join `clients` en emitidas.

### Feature 5 · PDF de factura ✅
- Route Handler que genera el PDF descargable. Los datos del emisor y del cliente salen solo de los snapshots que se guardan al emitir (`issuer_snapshot` y `client_snapshot`, D-B30).
- **Subtareas:** ✅ 5.1 dominio (`buildInvoicePdfData`) · ✅ 5.2 Route Handler `GET /facturas/[id]/pdf`, documento PDF y botón "Descargar PDF" en la ficha. Verificada a mano por el usuario (commit `1ca8954`).
- Contenido mínimo legal (RD 1619/2012, art. 6): número, fecha de emisión, emisor y cliente (nombre, NIF y domicilio), líneas, base, tipo y cuota de IVA desglosados por tipo, IRPF y total. Además, vencimiento, notas y contacto si lo hay.
- ✅ **5.1 Dominio del PDF** (aprobada por `testing` en la vuelta 1; 804 tests, antes 720):
  - `invoice-pdf.ts`: `buildInvoicePdfData(invoice, lines)` → `{ ok: true, data } | { ok: false, error: "invoice_not_issued" }`. `data` lleva `fileName`, `title`, fechas DD/MM/AAAA, `issuer`/`client`, líneas e importes ya formateados, `totals` (`vatBreakdown` o null si no cuadra con lo guardado, el mismo criterio que la ficha; `irpf` null si el tipo es 0) y `notes`;
  - un borrador → `{ ok: false }` (404 en la 5.2). Una emitida sin número, fechas o snapshots, o con un snapshot corrupto, lanza error (500), porque `invoices_issued_fields_check` lo hace imposible salvo corrupción (D-B21);
  - `invoice-snapshot.ts`: esquemas Zod únicos para los dos snapshots, compartidos con `invoiceClientForDisplay`. `email`/`phone` vacíos o ausentes se convierten en null;
  - `fileName` es seguro porque el número se valida con el mismo patrón que el check de la BD;
  - **Para la 5.2:** seleccionar también `issuer_snapshot` y las líneas con `.order("position")`; el importe del IRPF ya viene en negativo (no anteponer "-"); `formatCents` usa U+00A0 antes del "€" (comprobar que la fuente lo pinta); "21 %" lleva un espacio normal (valorar U+00A0);
  - mejora posible: `check (btrim(address) <> '')` en `clients`/`business_profiles` (con una dirección solo de espacios insertada por PostgREST, el listado de facturas de ese usuario fallaría).
- ✅ **5.2 Route Handler, PDF y botón** (aprobada por `testing` en la vuelta 1; 804 tests):
  - `@react-pdf/renderer` 4.9.2 (peer `react ^19`). `next.config.ts` no cambia, porque Next 16 ya lo incluye en la lista por defecto de `serverExternalPackages`;
  - `components/invoices/invoice-pdf-document.tsx`: A4 con Helvetica. Solo pinta `InvoicePdfData`. Cabecera de tabla `fixed`, filas `wrap={false}` y pie "Página X de Y". Se evitan dos fallos de react-pdf 4.9 con `lineHeight` (comentados en el código). Comprobado con PDFs reales de 5, 62 y 100 líneas (tildes, ñ, € y NBSP correctos);
  - `facturas/[id]/pdf/route.ts`: uuid → `requireUser()` → lecturas con RLS. Devuelve 404 si la factura no existe, es ajena o es un borrador, y 500 con un error de BD o un dato corrupto. Cabeceras `attachment; filename="factura-N.pdf"` y `private, no-store`;
  - ficha: `<a href download>` "Descargar PDF" (no `<Link>`, para evitar el prefetch), solo en emitidas y cobradas;
  - mejoras posibles: en un caso límite, la cabecera de la tabla podría salir sin filas si los totales caen solos en una página nueva; e2e de la descarga cuando haya Playwright.

### Feature 6 · Panel ✅
- Facturado en el mes y en el año (base imponible), pendiente de cobro y vencidas (total, con número de facturas), más una lista de hasta 5 facturas vencidas con enlace. Se suma en TS sobre las cabeceras (D-B36, D-B37).
- **Subtareas:** ✅ 6.1 dominio (`buildDashboardSummary`) · ✅ 6.2 página `/dashboard` (sustituye a la provisional). Verificada a mano por el usuario (commit `b5ee28c`).
- ✅ **6.1 Dominio del panel** (aprobada por `testing` en la vuelta 1; 859 tests, antes 804):
  - `dashboard-summary.ts`: `buildDashboardSummary(invoices, today)` → `{ billedThisMonth, billedThisYear, pending, overdue }`, cada uno con `{ cents, formatted, count }`, más `overdueList` (hasta 5, por `due_date` ascendente y luego año/secuencia; con `clientName`, `dueDate` formateada, `total` y `daysOverdueLabel`);
  - facturado = `subtotal` de las `issued` + `paid` con el mismo AAAA-MM o AAAA que hoy; pendiente y vencidas = `total` de las `issued` (de cualquier año); los borradores se ignoran. Reutiliza `isOverdue`;
  - validación: estado y fechas en todas las filas que no son borrador (lanza un error, D-B21); el número en todas las vencidas; el snapshot solo en las 5 que se muestran (no influye en ningún importe);
  - `daysBetweenIsoDates`, con aritmética entera y sin `Date`;
  - **Para la 6.2:** `select("id, number, status, issue_date, due_date, subtotal, total, client_snapshot")` (se puede excluir `draft` en la consulta); `today = isoDateInTimeZone(new Date(), BUSINESS_TIME_ZONE)` dentro de Suspense;
  - mejoras posibles: mover `daysBetweenIsoDates` a `date.ts` (que ya tiene el mismo patrón ISO); exportar un único `INVOICE_NUMBER_PATTERN` (ahora está duplicado en `invoice-pdf.ts` y `dashboard-summary.ts`).
- ✅ **6.2 Página del panel** (aprobada por `testing` en la vuelta 1; 897 tests, antes 859):
  - `/dashboard` (◐ PPR): `h1` estático; dentro de Suspense van `requireUser` → la consulta sin borradores (`.neq("status","draft")`) → `today` en hora de Madrid → `buildDashboardSummary`. Muestra el mes en curso, 4 tarjetas (`dl`; 1, 2 o 4 columnas; "Vencidas" en rojo y además con texto), la lista de vencidas (tarjetas en móvil y tabla desde `md`) y un estado vacío con enlaces;
  - `components/dashboard/`: `StatCard` y `OverdueInvoicesList`, los dos Server Components;
  - dominio: `formatMonthAndYear` (en `date.ts`, sin `Date` ni ICU) e `invoice-count.ts` (`formatInvoiceCount` y `formatUnpaidInvoiceCount`);
  - cifras con un seed creado el 01/12/2026, comprobadas por `testing` contra el SQL: mes 0,00 €; año 1.218,80 € (3); pendiente 937,09 € (2); vencidas 566,76 € (1, hace 10 días);
  - mejoras posibles: `error.tsx` en `(app)` (los datos corruptos muestran la página genérica de Next); filtros en `/facturas` (`?estado=vencida`) para los enlaces de las tarjetas.

### Feature 7 · Enviar factura por WhatsApp ✅
- Botón **"Enviar por WhatsApp"** en la ficha de una factura emitida: abre `https://wa.me/?text=…` con el mensaje ya escrito (número, cliente, importe y vencimiento). Si la factura está vencida, el texto es un **recordatorio de pago**.
- **Sin número de teléfono:** el usuario elige el contacto en WhatsApp (D-B38). No se puede adjuntar ni enlazar el PDF: `wa.me` solo admite texto y la URL del PDF exige sesión.
- La lógica (texto y URL codificada) es una función pura del dominio con tests, sin `IntegrationProvider` (D-D6).
- ✅ **7.1 Dominio y enlace** (aprobada por `testing` en la vuelta 1; 912 tests, antes 897). Verificada a mano por el usuario (commit `5bc135d`):
  - `invoice-whatsapp.ts`: `buildInvoiceWhatsAppMessage` (mensaje normal o recordatorio si está vencida; lanza un error con textos vacíos) y `buildWhatsAppUrl` (`https://wa.me/?text=` + `encodeURIComponent`). Hay tests de €, tildes, ñ, `& ? # + %`, saltos de línea, comillas y de la inyección `&phone=`;
  - el formato `wa.me/?text=urlencodedtext` sale de la FAQ oficial "How to use click to chat" (whatsapp.com/faq/en/general/26000030);
  - ficha: `<a target="_blank" rel="noopener noreferrer">` "Enviar por WhatsApp" / "Recordar pago por WhatsApp", solo si el estado guardado es `issued`. Es un Server Component, sin JavaScript en el cliente;
  - mejoras posibles: que el dominio reciba céntimos y la fecha ISO y formatee él mismo; `aria-label` que empiece por el texto visible (WCAG 2.5.3; pasa lo mismo en "Descargar PDF").
- ✅ **7.2 Compartir el PDF con la Web Share API** (D-B39; aprobada por `testing` en la vuelta 1; 934 tests, antes 912). Verificada por el usuario (commit `2f12789`). En macOS se abre la hoja de compartir del sistema, y WhatsApp solo aparece si la app de escritorio tiene activada su extensión (WhatsApp Web no puede aparecer). El usuario lo da por bueno:
  - `components/invoices/share-invoice-button.tsx` (cliente): el render inicial es el enlace `wa.me` de la 7.1, sin hydration mismatch. Tras montar descarga el PDF y, si `canShare({ files })` lo acepta, cambia a un botón "Compartir factura" / "Recordar pago" que llama a `share({ files, text, title })` (el primer `await` del manejador). `AbortError` no hace nada; ante otro error vuelve al enlace con un aviso `role="alert"` y el foco en él;
  - dominio: `invoice-share.ts` (`buildInvoiceShareLabels` e `isShareCancellation`) y `invoicePdfFileName`/`invoicePdfTitle` exportados desde `invoice-pdf.ts`;
  - `aria-label` que empiezan por el texto visible (WCAG 2.5.3), también en el enlace;
  - mejoras posibles: comprobar `Content-Type: application/pdf` antes de crear el `File` (con una redirección a HTML se compartiría un archivo corrupto); descargar el PDF solo cuando el botón entre en pantalla.

### ~~Presupuesto con IA~~ y ~~Exportar a CSV~~ · descartadas (D-D6)

### Feature 8 · Calidad y entrega 🟡
- **Responsive:** escritorio y móvil.
- **Tests unitarios** del dominio con Vitest.
- **Tests e2e** de los flujos clave en escritorio y móvil con Playwright. Cada test usa su propio usuario demo.
- **README cuidado** (ver la sección 5) y despliegue final en Vercel.
- **Subtareas:** ✅ 8.1 README en español para los evaluadores (demo https://facturacion-ia-five.vercel.app/, repo público y contacto; aprobado por `testing` en la vuelta 1, que verificó cada ruta, script, versión, botón, D-xx y el recorrido contra el seed) · ✅ 8.2 revisión responsive (aprobada por `testing` en la vuelta 1; revisión estática, pendiente la verificación del usuario con DevTools) · ✅ 8.3 e2e con Playwright (D-C9) · ⏳ retoque final del README y despliegue.
- ✅ **8.3 E2E con Playwright** (D-C9; aprobada por `testing` en la vuelta 1; 6/6 en unos 28 s):
  - `@playwright/test` 1.65 (solo Chromium); `playwright.config.ts` con los proyectos `desktop` y `mobile` (Pixel 7, `*.mobile.spec.ts`), `workers` 1, `retries` 0, `es-ES`/Madrid y `webServer` (build + start) solo si no hay `BASE_URL`; script `npm run test:e2e`;
  - `tests/e2e/`: `access`, `clients`, `quote-to-invoice`, `invoice-lifecycle` (el pendiente del panel se compara en céntimos con el valor inicial), `invoice-pdf-whatsapp` (descarga real `%PDF-`, 404 del borrador y `href` de `wa.me`) y `responsive.mobile`. `helpers.ts` con `startDemo`/`endDemo` (`afterEach`, siempre se pulsa "Salir");
  - 6 usuarios demo por ejecución. En Chromium headless no hay `navigator.share`, así que el flujo 5 es determinista;
  - mejoras posibles: nombre accesible en `StatCard` (hoy el test localiza la tarjeta por `dt`/`dd`); `addInitScript` que quite `navigator.share` para poder usar `--headed`; esperar a que exista "Total" antes de leer el resumen en `invoice-lifecycle`.
- ✅ **8.2 Responsive** (cálculo sobre 328 px útiles a 360 px):
  - navegación: `gap-4 sm:gap-6` (antes desbordaba: ~331 px frente a 328), `overflow-x-auto` contenido en el `ul`, `NavLink` desplaza la barra al enlace activo y el foco se dibuja por dentro (`-outline-offset-2`, necesario porque el `overflow` lo recortaba);
  - "Salir": `h-11 sm:h-10` (44 px en móvil);
  - fichas de factura y presupuesto: `dl` con `grid-cols-1` (evita que una URL o una palabra larga ensanche la página); los botones de la cabecera de la factura ocupan todo el ancho en móvil;
  - editor de líneas: la fila de columnas empieza en `lg` y no en `md` (a 768 px la descripción medía ~58 px); en `lg+` queda idéntico;
  - mejoras posibles: enlaces de texto con un objetivo táctil de ~20 px ("Volver a…", "Editar" en las tarjetas); la etiqueta "Importe de la línea N" ocupa dos líneas en la tarjeta; `globals.css` fuerza Arial e ignora Geist.

---

## 3. Decisiones tomadas (y por qué)

### A. Acceso y seguridad
- **D-A1 · Usuario anónimo por sesión, no una cuenta demo compartida.**
  - **Por qué:** cada evaluador tiene datos limpios, nadie pisa a nadie, se pueden probar acciones destructivas y la numeración empieza en `2026-0001`.
  - Se usan los *anonymous sign-ins* de Supabase, sin necesidad de la clave `service_role`.
- **D-A2 · Borrado: al pulsar "Salir" + pg_cron cada hora (24 h).**
  - **Por qué:** cerrar la pestaña no avisa al servidor.
  - Vercel Cron en Hobby solo se ejecuta una vez al día. pg_cron funciona dentro de la BD, sin claves.
- **D-A3 · "Confirm email" activado y "Allow new users to sign up" activado.**
  - **Por qué:** con la clave pública, cualquiera puede llamar a `/auth/v1/signup`. Con la confirmación activada, esas cuentas no pueden entrar. El SMTP gratuito solo envía al equipo, 2 emails por hora.
  - Si se desactivara, crearían cuentas **permanentes** que la limpieza no borra, porque solo borra las anónimas.
- **D-A4 · ~~Tope global diario de la IA, además del límite por usuario.~~** Obsoleta: la IA se descartó (D-D6).
  - **Por qué:** crear otro usuario demo reinicia el límite de 10 al día, y la cuota gratuita de Gemini es por proyecto.
- **D-A5 · Abuso en la creación de usuarios:** el límite de Supabase de 30 registros anónimos por hora y por IP, más la limpieza de 24 h. El CAPTCHA (Turnstile) queda como mejora opcional, anotada en el README.
- **D-A6 · Seguridad en capas:**
  1. el proxy redirige al navegar (`getClaims()`, rápido);
  2. `requireUser()` (`getUser()`) en cada Server Action;
  3. RLS en cada tabla.
  - Borrar un usuario no invalida al momento su JWT, que dura hasta 1 h. Por eso las acciones usan `getUser()`.
  - `startDemo` es la excepción intencionada a `requireUser()`: es la acción que crea la sesión.
- **D-A7 · `useActionState` en vez de `useFormStatus` para el botón de la demo.**
  - **Por qué:** la guía de formularios de Next 16 lo recomienda para mostrar errores devueltos por la acción, y ya da `pending`, así que un solo hook basta.
- **D-A9 · El proxy confirma con `getUser()` solo al entrar en `/` con sesión.**
  - **Por qué:** el JWT de un usuario borrado por el cron sigue siendo válido hasta 1 h. Con `getClaims()` solo, `/` → `/dashboard` → `requireUser()` → `/` sería un bucle. Hacerlo solo en `/` mantiene rápidas el resto de rutas.
  - Se llama siempre, sin intentar deducir si `getClaims()` ya lo hizo por dentro, para no depender de detalles internos de auth-js. Coste aceptado: con tokens HS* o sin `kid` hay dos llamadas a Auth al entrar en `/` con sesión.
- **D-A10 · El proxy solo redirige GET/HEAD.**
  - **Por qué:** las Server Actions son POST (`proxy.md`) y pueden llegar sin la cabecera `Next-Action`: un formulario enviado sin JS (`server-action-request-meta.js`). Redirigirlas las rompería; ya se protegen con `requireUser()`.
- **D-A8 · `signOut({ scope: 'local' })` al salir.**
  - **Por qué:** borra las cookies antes de llamar a Supabase. Con `global`, un error de red o un 5xx conserva la sesión (`GoTrueClient._signOut`, auth-js 2.119.2). La cuenta anónima solo tiene una sesión y acaba de borrarse.

### B. Modelo de datos
- **D-B0 · El modelo se crea por features.** Cada feature añade solo las tablas y columnas que necesita, en su propia migración.
- **D-B1 · Numeración sin huecos.**
  - Los borradores **no tienen número**.
  - Al emitir, `issue_invoice(id)` hace en **una transacción** `insert into document_counters … on conflict do update set last_number = last_number + 1 returning`. La fila del contador queda bloqueada: dos emisiones simultáneas se ponen en cola. Si algo falla, se deshace todo.
  - Además, `unique (user_id, series, year, number)`.
  - Descartados:
    - `sequence`: deja huecos si una transacción falla;
    - `MAX()+1`: duplica números con peticiones simultáneas;
    - numerar el borrador: deja huecos al borrarlo.
- **D-B2 · Los totales los calcula el dominio y se guardan en la cabecera** (`subtotal`, `vat_total`, `irpf_total` y `total`).
  - **Por qué:** el panel suma fácilmente y una factura emitida queda congelada.
- **D-B3 · El bloqueo de facturas emitidas se hace en la BD con triggers.** No se puede editar la cabecera (salvo marcarla como cobrada), ni tocar sus líneas, ni borrarla. Protege aunque alguien llame a la API directamente.
- **D-B4 · "Vencida" no se guarda, se calcula.** Así no hace falta un proceso nocturno y siempre es correcto.
- **D-B5 · `client_snapshot jsonb` al emitir.** Si el cliente cambia después, la factura emitida conserva los datos que tenía.
- **D-B6 · RLS de las líneas a través de la tabla padre.** Las líneas no llevan `user_id`: la política comprueba con `exists` que la factura o el presupuesto es del usuario. Hay un índice por la FK.
- **D-B7 · Dinero en `numeric(12,2)` y cantidades también en `numeric(12,2)`** (antes `numeric(12,3)`; el usuario consideró sobreingeniería el tercer decimal para el MVP). `check` en IVA (0/4/10/21), en IRPF (0–100) y en los estados.
- **D-B8 · `business_profiles` (emisor):**
  - `name`, `tax_id` (NIF/CIF, **no son impuestos**) y `address` son obligatorios, porque lo exige el RD 1619/2012, art. 6;
  - `email` y `phone` son opcionales: van en el PDF y el teléfono podría usarse con WhatsApp.
- **D-B9 · Los datos demo van en `seed_demo_data()`, no en `seed.sql`.**
  - **Por qué:** `seed.sql` se ejecuta una sola vez para toda la BD, y cada usuario demo necesita sus propios datos.
  - En SQL por atomicidad: supabase-js no tiene transacciones.
- **D-B10 · SQL-first con la CLI, sin ORM.**
  - **Por qué:** lo importante del esquema es la RLS, las funciones, los triggers y el cron, y un ORM los cubre a medias. Además, Drizzle necesitaría una conexión directa que se salta la RLS.
  - Los tipos se generan con `supabase gen types`.
  - Los esquemas declarativos requieren Docker: es una posible mejora futura.

- **D-B11 · Sin borrado de clientes en el MVP.**
  - **Por qué:** las facturas apuntarán a los clientes, y borrar uno con documentos obliga a decidir qué pasa con ellos. Se pospone.
- **D-B12 · `tax_id` obligatorio, único por usuario, solo formatos españoles y sin comprobar el dígito de control.**
  - **Por qué:** obligatorio porque una factura completa exige el NIF del destinatario (RD 1619/2012, art. 6). Se valida el **formato** (NIF, NIE, CIF), pero **no** el cálculo de la letra o dígito de control (decisión del usuario). Se normaliza (mayúsculas, sin espacios ni guiones) para que `unique (user_id, tax_id)` funcione.
  - Los clientes extranjeros (NIF-IVA intracomunitario) quedan fuera de alcance (README).
  - No se aceptan los NIF K/L/M (menores, residentes en el extranjero y extranjeros sin NIE). El usuario lo considera sobreingeniería para la demo.
  - La dirección es un solo campo de texto obligatorio, como en `business_profiles`.
- **D-B13 · Búsqueda con un formulario GET (`/clientes?q=`).**
  - **Por qué:** funciona sin JS, la URL se puede compartir y la consulta se hace en el servidor. La búsqueda mientras se escribe queda como mejora posible.

- **D-B14 · Cálculo del dinero en enteros (céntimos) con redondeo half-up.**
  - **Por qué:** con coma flotante, `0.1 + 0.2 ≠ 0.3`. Los precios van en céntimos y las cantidades en centésimas (la misma escala × 100), y solo se redondea en puntos definidos.
  - Base de cada línea redondeada a céntimos; IVA por tipo sobre la suma de bases de ese tipo (desglose por tipo, RD 1619/2012, art. 6); IRPF sobre la base total; total = base + IVA − IRPF.
  - IRPF: un tipo por presupuesto; en la interfaz, 0 %, 7 % y 15 % (la BD admite 0–100, D-B7).
  - El servidor recalcula siempre los totales; nunca se fía de los que llegan del formulario. El mismo código puro muestra los totales en vivo en el navegador.
- **D-B15 · `save_quote()` en SQL para guardar cabecera y líneas de forma atómica** (security invoker, pasa por la RLS). Los totales los calcula TS; la función solo los guarda en una transacción.
- **D-B16 · Tabla genérica `document_counters (user_id, series, year, last_number)`** para la numeración. Presupuestos con la serie `P`; las facturas la reutilizarán.
- **D-B17 · Estados del presupuesto:** `draft → sent → accepted | rejected`. Solo se edita y se borra en borrador. Las transiciones válidas son una función del dominio con tests.

- **D-B18 · Presupuestos y facturas en tablas separadas (`quotes`/`invoices`), con el código compartido.**
  - **Por qué:** comparten líneas y totales, pero sus reglas son distintas: numeración (al crear frente a al emitir sin huecos), estados, fechas, bloqueo por triggers y `client_snapshot`. Con una tabla única con `type`, cada regla legal de las facturas se volvería condicional. Lo común se reutiliza en el dominio y en los componentes.
  - Alternativa descartada: una tabla única con tipo (*single table inheritance*), propuesta por el usuario y valorada.
- **D-B19 · FK compuesta `(client_id, user_id) → clients(id, user_id)` en los documentos.**
  - **Por qué:** las comprobaciones de FK se saltan la RLS. Con una FK simple, un usuario podría apuntar al cliente de otro.

- **D-B20 · Funciones internas en el esquema `private`.**
  - **Por qué:** PostgREST solo expone `public` (y `graphql_public`). Lo que no debe llamarse por la API (p. ej. avanzar contadores) va en `private`. Cada función nueva en `private` debe hacer `revoke execute … from public, anon`, porque Postgres concede EXECUTE a PUBLIC por defecto.
- **D-B21 · Los estados se validan al leer (`parseQuoteStatus`) y un valor inválido lanza un error.**
  - **Por qué:** el `check` de la BD lo hace imposible, pero los tipos generados lo exponen como `string`. Es mejor fallar a la vista que pintar un estado ficticio.
  - Descartado: migrar a un `enum` de Postgres, porque es incómodo de modificar y solo hay 4 estados fijos (D-B17).
- **D-B22 · Formularios con líneas dinámicas: campos controlados y envío con `preventDefault` + `startTransition(formAction)`.**
  - **Por qué:** React 19 resetea los formularios tras una action. Así se evita y, si el servidor devuelve errores, el editor carga `state.values`. Se mantiene `action={formAction}` como respaldo sin JS.
  - Las keys de las líneas son `line-N` con un contador que solo crece, no el índice.
- **D-B23 · La fecha de emisión la pone `issue_invoice()` con la fecha de hoy y no se puede elegir.**
  - **Por qué:** el orden de los números debe coincidir con el de las fechas. Si se pudiera elegir, la `2026-0005` podría quedar con una fecha anterior a la `2026-0004`.
- **D-B24 · El borrador guarda un plazo de pago en días (`payment_terms_days`, 30 por defecto, 0–120) y no una fecha de vencimiento.** `issue_invoice()` asigna a la vez `number`, `issue_date` (hoy) y `due_date = issue_date + plazo`; en el borrador las tres son `null`.
  - **Por qué:** el borrador no tiene fecha de emisión, así que cualquier fecha guardada en él quedaría vieja o habría que sobrescribirla. Con `null` el dato nunca miente, y no hace falta validar que el vencimiento sea anterior a la emisión. Es como trabajan los ERP ("pago a 30 días"). La UI muestra "se asignará al emitir (hoy sería …)".
  - Se pierde poder elegir una fecha exacta arbitraria (decisión del usuario).
- **D-B25 · Una factura por presupuesto (`unique` en `quote_id`), solo desde presupuestos aceptados.** También se pueden crear facturas sin presupuesto.
  - **Por qué:** la facturación parcial (por hitos o anticipos) es real, pero complica el MVP. Se muestra el aviso "Facturación parcial: próximamente" para dejar claro que se conoce el caso (decisión del usuario). Si se borra el borrador, el presupuesto se puede volver a convertir.
- **D-B26 · "Cobrada" es definitivo en el MVP** (no hay vuelta a `issued`), así el trigger de bloqueo queda más simple.
- **D-B1 corregida:** la numeración usa la tabla genérica `document_counters` (D-B16), no una `invoice_counters` aparte.
- **D-B27 · Número de factura `2026-0001` guardado como texto, con la serie interna `F` en `document_counters`.** Es `null` en el borrador y lleva `unique (user_id, number)`.
  - **Por qué:** es coherente con `quotes.number` (`P-2026-0001`); la serie `F` separa el contador del de los presupuestos. Descartado: año y número como enteros (ordenan mejor, pero rompen la coherencia y el límite de 9.999 al año no es un problema real).
- **D-B28 · La fecha de emisión se calcula en hora de Madrid en SQL: `(now() at time zone 'Europe/Madrid')::date`.**
  - **Por qué:** `current_date` en Supabase es UTC. El 1 de enero a las 00:30 en Madrid, la factura saldría con fecha y número del año anterior. Es la misma zona que `BUSINESS_TIME_ZONE` del dominio.
- **D-B29 · Bloqueo de facturas en tres capas (desarrolla D-B3):**
  1. Permisos por columna: `authenticated` solo puede hacer `UPDATE` en las columnas editables del borrador; nunca en `status`, `number`, `issue_date`, `due_date` ni en los snapshots.
  2. Las transiciones solo se hacen con funciones `security definer`: `issue_invoice(id)` y `mark_invoice_paid(id)`.
  3. Triggers como última barrera: fuera de `draft` solo se permite `issued → paid`; las líneas no cambian; solo se borran los borradores. El `insert` exige `status = 'draft'` y `number` nulo.
  - **Por qué:** con las políticas de siempre, un `UPDATE` directo por PostgREST podría poner `status = 'issued'` con un número inventado. Los permisos cierran el camino fácil y los triggers protegen aunque mañana se añada una política mal hecha.
- **D-B30 · `issuer_snapshot jsonb` además de `client_snapshot` (amplía D-B5).** Al emitir se copian los datos de `business_profiles`. El PDF lee solo los snapshots.
  - **Por qué:** si el emisor cambia su dirección fiscal, una factura emitida debe conservar los datos que tenía.
- **D-B31 · `save_invoice()` como `save_quote()` (invoker, 1–100 líneas, `invoice_not_editable`), `quote_id` con FK compuesta a `quotes` y `unique`, y `check (payment_terms_days between 0 and 120)`.**
  - **Por qué:** el límite de líneas en SQL cierra el hueco de un presupuesto manipulado por PostgREST (4.1b); la FK compuesta, por D-B19.
- **D-B32 · Seed de facturas:** una cobrada, una emitida en plazo, una vencida (correlativas, con fechas relativas a hoy en hora de Madrid y numeradas con el año de cada fecha) y un borrador convertido desde P-0001.

- **D-B33 · El editor de líneas se extrae a `src/components/documents/document-form/` antes de construir el de facturas (4.4a); cada documento conserva solo su cabecera.**
  - **Por qué:** aplica D-B18 también a la UI, igual que se hizo con el dominio en la 4.1a. Duplicar unas 900 líneas obligaría a arreglar cada fallo dos veces. Se hace en un paso aparte para comprobar que presupuestos no cambia.
  - Alternativa descartada: copiar el editor (más rápido ahora, pero con duplicación).
- **D-B34 · PDF con `@react-pdf/renderer` en un Route Handler.**
  - **Por qué:** el PDF se escribe con componentes JSX, en JavaScript puro y sin navegador, así que cabe en una función gratuita de Vercel. Toda la lógica (validar snapshots, desglose y nombre del archivo) va en el dominio para poder testearla.
  - Alternativas descartadas: `pdf-lib`/`pdfkit` (dibujo por coordenadas; `pdfkit` tiene problemas de bundling de fuentes), Chrome headless (unos 50 MB y arranques en frío lentos) y `window.print()` (no lo genera el servidor).
- **D-B35 · Solo hay PDF de facturas emitidas y cobradas; un borrador da 404.**
  - **Por qué:** el PDF lee solo los snapshots (D-B30), y un borrador no tiene ni número ni snapshots. Una vista previa obligaría a mantener una segunda fuente de datos.
- **D-B36 · Los totales del panel se suman en TS (dominio) sobre las cabeceras de las facturas que no son borrador, no con `SUM` en SQL.**
  - **Por qué:** no hace falta migración, la regla de "vencida" (fecha de hoy en Madrid, D-B4) sigue en un solo sitio y se testea con Vitest. Leer las filas en lugar de un agregado es irrelevante con el volumen de un autónomo.
  - Alternativa descartada: una función RPC con `SUM`. Revisar si el volumen creciera a decenas de miles de facturas.
- **D-B37 · "Facturado" es la base imponible (sin IVA ni IRPF); "Pendiente de cobro" y "Vencidas" usan el total.**
  - **Por qué:** el IVA no es un ingreso del autónomo (se ingresa a Hacienda), y la base es lo que cuenta para el IRPF y el modelo 130. Lo pendiente sí es lo que el cliente tiene que pagar.
  - Alternativas descartadas: el total en todas las tarjetas (infla la facturación) o mostrar las dos cifras (más ruido).
- **D-B38 · WhatsApp sin número de teléfono: `wa.me/?text=…`.**
  - **Por qué:** los clientes no tienen teléfono en la BD. Añadirlo obligaría a una migración, a cambiar el formulario de clientes, el seed y los tipos. Sin número, WhatsApp se abre con el mensaje escrito y el usuario elige el contacto.
  - Alternativa descartada: una columna `phone` opcional en `clients`.
- **D-B39 · El PDF se comparte con la Web Share API (`navigator.share({ files, text })`), con `wa.me` como respaldo.**
  - **Por qué:** `wa.me` solo admite texto. La Web Share API abre la hoja de compartir del sistema con el PDF adjunto, sin servidor nuevo, BD ni claves. Funciona en Safari (iOS y macOS), Edge y Chrome 128+; donde no exista, el botón sigue siendo el enlace `wa.me`.
  - Riesgos a verificar en un móvil real: que WhatsApp conserve el texto junto al archivo, y la activación por gesto de usuario (por eso el PDF se descarga antes del clic).
  - Alternativas descartadas: un enlace público firmado al PDF (secreto nuevo o Storage, expone la factura y caduca con la demo) y la API de WhatsApp Business (cuenta de Meta y tokens; no es gratuita ni simulada).

### C. Infraestructura
- **D-C1 · Funciones de Vercel en `arn1` (Estocolmo)**, junto a Supabase (`eu-north-1`), fijadas en `vercel.json`.
- **D-C2 · Sin la integración Supabase de Vercel.** Ya existía un proyecto, los nombres de las variables no coinciden con los nuestros, e inyectaría la clave `service_role`.
- **D-C3 · `cacheComponents` activado:** leer la sesión obliga a usar `<Suspense>`.
- **D-C5 · `await connection()` al principio de `requireUser()`.**
  - **Por qué:** con `partialPrefetching`, Next prerenderiza el App Shell con las cookies de la sesión, y supabase-js compara `Date.now()` con la caducidad del token. Eso da el error "unstable value `Date.now()` while prerendering". `connection()` obliga a que la comprobación de sesión se haga en una petición real; en las Server Actions se resuelve al instante.
  - Descartados: `"use cache: private"`, porque cachearía la comprobación de sesión (choca con D-A6); `io()`, porque se resuelve en silencio dentro de `"use cache"`, mientras que `connection()` da error y así protege. Desactivar `partialPrefetching` solo tapaba el síntoma.
- **D-C6 · `revalidatePath` tras escribir, aunque no haya `"use cache"`.**
  - **Por qué:** el `redirect` ya trae el destino con datos frescos, pero el router del navegador guarda las páginas para atrás/adelante y solo las descarta si la acción revalida (`server-action-reducer.js`, `invalidateBfCache`). Sin él, "Atrás" mostraría datos viejos.
- **D-C7 · Route group `(app)` con un layout común para el área privada.**
  - **Por qué:** todas las features heredan la navegación y la cabecera. El layout **no** es la barrera de seguridad: no se vuelve a renderizar en cada navegación, así que cada página que lee datos llama a su propio `requireUser()`.
- **D-C8 · Next 16 conserva las páginas con `<Activity>`: los formularios se resetean con `key`.**
  - **Por qué:** con Cache Components, al navegar la página se oculta y no se desmonta (`preserving-ui-state.md`), y se conservan el estado de React y el DOM de los inputs. Un input no controlado que el usuario ya tocó ignora un `defaultValue` nuevo.
  - **Los formularios no conservan borradores** (decisión del usuario): al salir, por cualquier vía, se descarta lo no guardado. Al ocultarse, el formulario se vuelve a montar. Edición: además `key` derivada de `updated_at`, para que `useActionState` arranque con los datos frescos.
  - En los e2e, localizar los elementos con `getByRole`/visibles, porque Activity deja el DOM oculto en la página.
- **D-C9 · E2E con Playwright: build local (`npm run build && npm start` desde `webServer`) contra el Supabase remoto, con `BASE_URL` opcional para lanzarlos contra Vercel. Flujos 1-5 en escritorio y el 6 (responsive) en móvil emulado; cada test crea su usuario demo y pulsa "Salir" al terminar.**
  - **Por qué:** se prueba el código antes del push. No hay Supabase local (sin Docker, D-C4). El límite de 30 registros anónimos por hora y por IP (D-A5) obliga a gastar pocos usuarios: ~6 por ejecución, unas 5 ejecuciones por hora. "Salir" borra el usuario en cascada, como haría un evaluador; si un test falla a medias, lo limpia el cron de 24 h.
  - Alternativas descartadas: solo contra Vercel (detecta tarde); los flujos completos también en móvil (~11 usuarios por ejecución); dejar la limpieza al cron.
- **D-C4 · Sin Docker:** las migraciones se aplican directamente al proyecto remoto con `npm run migration`. Solo las aplica el usuario.

### D. Proceso
- **D-D1 · Historial honesto.** El setup inicial (Next, Supabase, Vercel y la migración `demo_access`) se hizo manualmente. Desde el commit `89b4a14 feat: claude agents` (el sistema de agentes orquestador, develop y testing), el desarrollo pasa por el ciclo Orquestador → Develop → Testing. **No se reescribe el historial.**
- **D-D2 · El código anterior a los agentes se audita con `testing`** contra las directrices, en lugar de rehacerse.
- **D-D3 · `develop` no toca el índice de git** (`git add`, `git rm --cached`…), regla en `.claude/agents/develop.md`.
  - **Por qué:** en la 3.4b `develop` hizo `git rm --cached` para no dejar un test borrado en el staging. Era correcto, pero el staging es del usuario.
- **D-D4 · Los encargos incluyen los helpers del dominio ya existentes del área que tocan.**
  - **Por qué:** en la 3.4b se creó `local-date.ts` sin saber que existía `date.ts` (los subagentes empiezan sin contexto). Se fusionaron.
- **D-D5 · Antes de refactorizar algo sin commit, el usuario hace `git add`** para que `testing` tenga una referencia exacta con la que comparar.
- **D-D6 · Alcance recortado por el usuario (01/12/2026): se eliminan el presupuesto con IA y la exportación a CSV, y se mantiene solo el envío por WhatsApp, sin el patrón `IntegrationProvider`.**
  - **Por qué:** WhatsApp (`wa.me`) no necesita servicio externo, clave de API ni tablas nuevas. La IA exigía clave de Gemini en `.env` y en Vercel, la tabla `ai_usage` con límites (D-A4), un prompt y la validación de la salida. Con una sola integración simulada, una interfaz de adaptadores es sobreingeniería.
  - Quedan obsoletas: D-A4 y las notas del README sobre Gemini y Holded.

---

## 4. Próximos pasos
1. ⏳ **Piloto del sistema de agentes,** en una sesión nueva de Claude Code:
   - preguntar el rol;
   - pedir a `testing` una auditoría de la migración `demo_access` y de `src/lib/supabase/` contra las directrices;
   - y/o un ciclo completo pequeño: añadir el script `npm run types` = `supabase gen types typescript --remote --schema public > src/types/database.ts`.
2. ✅ Stash aplicado y **feature 1.3** terminada.
3. ✅ **Feature 1.4: proxy.** ✅ **1.5: interfaz mínima.**
4. ✅ `server-only` importado en `session.ts` (el build falla si un componente cliente lo importa) y regla `@typescript-eslint/no-unused-vars` con el patrón `^_` en `eslint.config.mjs` (el prefijo `_` = "no usado a propósito").
5. ✅ **Verificación manual de la Feature 1** en local por el usuario (entrar, incógnito, dos ventanas, salir, usuario borrado sin bucle). Commit `605eb23` subido.
6. ✅ **Feature 2 (Clientes)** terminada y verificada por el usuario (commit `cd87294`).
8. ✅ **Feature 3 (Presupuestos)** terminada y verificada por el usuario (3.1-3.4c; el modal en el commit `90dc0d1`).
9. ✅ **Feature 4 (Facturas)** terminada y verificada por el usuario (4.1 a 4.4c; último commit `3f70bdc`).
10. ✅ **Feature 5 (PDF de factura)** terminada y verificada por el usuario (5.1 y 5.2; commit `1ca8954`).
11. ✅ **Feature 6 (Panel)** terminada y verificada por el usuario (6.1 y 6.2; commit `b5ee28c`).
12. ✅ **Feature 7 (WhatsApp)** terminada y verificada por el usuario (7.1 `5bc135d` y 7.2 `2f12789`).
13. 🟡 **Feature 8 (Calidad y entrega):** 8.1 (README), 8.2 (responsive) y 8.3 (e2e) hechas; siguiente: retoque final del README y despliegue. Para el retoque final del README: actualizar la cifra de tests y quitar el aviso de e2e pendientes; documentar `npm run test:e2e` (6 usuarios por ejecución, límite de 30 por hora, `BASE_URL` para lanzarlos contra Vercel, `npx playwright install chromium`, no tener `next dev` abierto); añadir `app` a la lista de `components/`; citar D-B30 junto a D-B35 en la decisión del PDF.
7. ⏳ Diseño: `globals.css` conserva de la plantilla `font-family: Arial, Helvetica` y sobrescribe Geist; revisarlo cuando se haga el diseño definitivo.

---

## 5. Notas para el README (no olvidar)
- **Cómo probarla:** URL pública + botón "Probar la demo". No hacen falta credenciales. La cuenta se borra al salir o en 24 h.
- **Fuera de alcance:**
  - facturas rectificativas;
  - Verifactu/TicketBAI;
  - envío por email;
  - pagos parciales;
  - facturación parcial de un presupuesto (hay un aviso de "próximamente", D-B25);
  - facturas recurrentes;
  - multiempresa.
- **Integración simulada:** envío por WhatsApp con un enlace `wa.me` y el mensaje ya escrito (sin API de WhatsApp Business).
- **Descartado del alcance:** el presupuesto con IA y la exportación a CSV (D-D6).
- **Cómo se ha construido:** el sistema de agentes y el historial (D-D1).
- **Mejoras posibles:** CAPTCHA en la demo, esquemas declarativos con Docker y un hook `Stop` en Develop que ejecute `tsc` y `lint`.
- **Cómo ejecutarlo en local:**
  - variables de `.env.example`;
  - `npm run dev`;
  - `npm run migration` para el esquema.
