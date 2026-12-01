# facturacion-ia

Mini-ERP de facturación para autónomos y pymes: clientes, presupuestos y facturas con IVA e IRPF, numeración sin huecos, PDF, panel y envío por WhatsApp. Construido con Next.js, Supabase y un sistema de 3 agentes de Claude Code.

**[Probar la demo → https://facturacion-ia-five.vercel.app/](https://facturacion-ia-five.vercel.app/)**

- Sin credenciales: el botón **"Probar la demo"** crea una cuenta anónima con datos de ejemplo.
- Cada evaluador tiene sus propios datos. La cuenta se borra al pulsar **"Salir"** o, como máximo, a las 24 h.
- Repositorio: <https://github.com/adriancanodev/facturacion-ia>

---

## Recorrido de 2 minutos

La cuenta demo trae una empresa emisora ("Demo Consulting S.L."), 5 clientes, 3 presupuestos (aceptado, enviado y borrador) y 4 facturas: una cobrada, una vencida, una emitida en plazo y un borrador creado desde el presupuesto aceptado.

1. **Panel.** Al entrar se abre `/dashboard`: facturado en el mes y en el año, pendiente de cobro y vencidas, con la lista de facturas vencidas.
2. **De presupuesto a factura.** En **Presupuestos**, abre el presupuesto **enviado** (`P-AAAA-0002`), pulsa **"Marcar como aceptado"** y después **"Crear factura"**. Se crea un borrador con las mismas líneas y se abre su ficha.
   - El presupuesto aceptado de ejemplo (`P-AAAA-0001`) ya tiene su borrador: muestra **"Ver factura en borrador"**.
3. **Editar y emitir.** En el borrador, **"Editar"** permite cambiar líneas, IVA (21/10/4/0 %), IRPF y plazo de pago; los totales se recalculan en vivo. Después pulsa **"Emitir"**:
   - recibe el siguiente número correlativo `AAAA-NNNN` (con las 3 facturas demo del mismo año, `AAAA-0004`), la fecha de hoy y el vencimiento;
   - desaparecen "Editar" y "Borrar": una factura emitida ya no se puede modificar, tampoco llamando a la API directamente.
4. **PDF.** En la factura emitida, **"Descargar PDF"**.
5. **WhatsApp.** **"Enviar por WhatsApp"** abre `wa.me` con el mensaje ya escrito. Si el navegador permite compartir archivos, el botón pasa a ser **"Compartir factura"** y adjunta el PDF. En la factura vencida, el texto es un recordatorio ("Recordar pago por WhatsApp" / "Recordar pago").
6. **Cobro.** Pulsa **"Marcar como cobrada"** en la factura vencida y vuelve a **Panel**: "Vencidas" y "Pendiente de cobro" bajan. "Facturado" no cambia, porque cuenta lo emitido (subió en el paso 3).

---

## Cómo se ha construido: el sistema de 3 agentes

El enunciado pide desarrollar la app con Claude Code y tres agentes. Su configuración está versionada en el repositorio:

| Agente      | Archivo                                                  | Qué hace                                                                                                                                                           |
| ----------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Orquestador | [`CLAUDE.md`](CLAUDE.md) (sección 5)                     | Planifica con el usuario, divide en tareas pequeñas, escribe los encargos y decide con los informes. No escribe código de la app.                                  |
| Develop     | [`.claude/agents/develop.md`](.claude/agents/develop.md) | Programa cada encargo siguiendo las normas del proyecto y devuelve un informe con los comandos ejecutados y su resultado.                                          |
| Testing     | [`.claude/agents/testing.md`](.claude/agents/testing.md) | Revisa el trabajo de Develop contra **24 DIRECTRICES (D1–D24)**: calidad, tests, seguridad, arquitectura, base de datos, interfaz y alcance. No modifica archivos. |

### El ciclo

```
Usuario ──OK──▶ Orquestador
                  │ encargo (plantilla)
                  ▼
               Develop ──informe──▶ Orquestador
                                      │ encargo + informe
                                      ▼
                                   Testing ──veredicto──▶ Orquestador
                                                            │
                         APROBADO ◀─────────────────────────┤
                            │                               │ RECHAZADO
                            ▼                               ▼
                 resumen + commit propuesto      fallos de vuelta a Develop
                                                 (máximo 3 vueltas)
```

### Reglas clave

- **Ningún agente hace commit, push ni stash.** El usuario revisa y hace los commits (Conventional Commits en español).
- **Las migraciones las aplica el usuario** (`npm run migration`). Los agentes solo pueden ensayarlas con `--dry-run`.
- **Los encargos siguen una plantilla:** objetivo, contexto, archivos, criterios de aceptación y fuera de alcance. Los subagentes empiezan sin contexto, así que todo va en el encargo.
- **Testing nunca aprueba por confianza:** ejecuta `tsc`, lint, build y tests, y cita cada fallo con `archivo:línea` y su directriz.
- **Historial honesto (D-D1).** El arranque (Next, Supabase, Vercel y la primera migración) se hizo a mano. Desde el commit `89b4a14` (`feat: claude agents`), todo el desarrollo pasa por el ciclo Orquestador → Develop → Testing. El historial no se ha reescrito.

[`docs/ROADMAP.md`](docs/ROADMAP.md) es la fuente de verdad: enunciado, estado de cada feature y subtarea, y **cada decisión con su porqué** y las alternativas descartadas (identificadores `D-A*`, `D-B*`, `D-C*`, `D-D*`).

---

## Funcionalidades

- **Acceso demo:** usuario anónimo de Supabase con datos de ejemplo; se borra al salir o por pg_cron a las 24 h.
- **Clientes:** alta, edición, listado y búsqueda (nombre, NIF/CIF, email). Validación del formato de NIF, NIE y CIF.
- **Presupuestos:** líneas con IVA 21/10/4/0 % e IRPF opcional, totales en vivo, numeración `P-AAAA-NNNN` y estados borrador → enviado → aceptado / rechazado.
- **Facturas:** desde cero o desde un presupuesto aceptado; estados borrador → emitida → cobrada, y "Vencida" calculada; numeración `AAAA-NNNN` sin huecos y bloqueo tras emitir.
- **PDF:** factura descargable con el contenido mínimo legal (RD 1619/2012, art. 6) y desglose de IVA por tipo.
- **Panel:** facturado en el mes y en el año, pendiente de cobro, vencidas y lista de hasta 5 facturas vencidas con enlace.
- **WhatsApp:** enlace `wa.me` con el mensaje escrito, o hoja de compartir del sistema con el PDF adjunto (Web Share API).

---

## Decisiones técnicas destacadas

Cada una está explicada en [`docs/ROADMAP.md`](docs/ROADMAP.md) con su identificador.

1. **Numeración sin huecos en Postgres (D-B1, D-B27).** `issue_invoice()` asigna el número en la misma transacción con un contador bloqueado por fila; un `sequence` deja huecos y `MAX()+1` duplica con concurrencia.
2. **Bloqueo de facturas en la base de datos (D-B3, D-B29).** Permisos por columna, transiciones solo con funciones `security definer` y triggers: protege aunque alguien llame a la API directamente.
3. **Snapshots de emisor y cliente (D-B5, D-B30).** Al emitir se copian en `jsonb`; si el cliente cambia después, la factura conserva sus datos.
4. **"Vencida" se calcula, no se guarda (D-B4).** Sin procesos nocturnos y siempre correcta.
5. **Dinero en `numeric` y en céntimos enteros en TypeScript (D-B7, D-B14).** Sin coma flotante y con redondeo half-up en puntos definidos.
6. **Lógica de negocio en un dominio puro con Vitest.** Totales, estados, validaciones, PDF, panel y WhatsApp viven en `src/lib/domain/`, sin React ni Supabase. El servidor recalcula siempre los totales (D-B14).
7. **Seguridad en 3 capas (D-A6).** El proxy redirige, `requireUser()` (`getUser()`) protege cada Server Action y la RLS es la última barrera en todas las tablas.
8. **PDF con `@react-pdf/renderer` desde los snapshots (D-B30, D-B34, D-B35).** JavaScript puro en una función gratuita de Vercel, sin Chrome headless.
9. **"Facturado" es la base imponible (D-B37).** El IVA no es un ingreso del autónomo; lo pendiente sí usa el total.
10. **Web Share API con respaldo `wa.me` (D-B38, D-B39).** Comparte el PDF sin servidor, BD ni claves nuevas.

---

## Stack

| Pieza                                              | Versión            |
| -------------------------------------------------- | ------------------ |
| Next.js (App Router, Turbopack, `cacheComponents`) | 16.4.6             |
| React                                              | 19.3.0             |
| TypeScript (modo `strict`)                         | ^5                 |
| Tailwind CSS                                       | 4.3.3              |
| `@supabase/ssr` / `@supabase/supabase-js`          | ^0.12.7 / ^2.119.2 |
| CLI `supabase` (Postgres 17)                       | ^3.3.0             |
| Zod                                                | ^4.6.7             |
| `@react-pdf/renderer`                              | ^4.9.2             |
| Vitest                                             | ^4.1.12            |
| Playwright (`@playwright/test`, solo Chromium)     | ^1.65.1            |

Despliegue en Vercel (funciones en `arn1`) y Supabase en `eu-north-1`.

```
src/
  app/                 rutas (App Router); área privada en el route group (app)/
  components/          UI por área: app, auth, clients, quotes, invoices, documents, dashboard, ui
  lib/
    domain/            lógica de negocio pura (importes, estados, PDF, panel, WhatsApp)
    supabase/          clientes de servidor, navegador y proxy
    auth/              Server Actions de acceso y requireUser()
    clients/ quotes/ invoices/   Server Actions de cada área
  types/database.ts    tipos generados de la BD
  proxy.ts             proxy de Next 16: refresca la sesión y redirige
supabase/
  config.toml
  migrations/          esquema versionado (SQL)
tests/                 tests de Vitest (domain/ y components/)
  e2e/                 tests e2e de Playwright
playwright.config.ts   proyectos desktop y mobile (Pixel 7) y webServer
docs/ROADMAP.md        features, estado y decisiones
.claude/agents/        develop.md y testing.md
```

---

## Requisitos del enunciado

| Requisito                                        | Estado | Dónde                                                                                      |
| ------------------------------------------------ | ------ | ------------------------------------------------------------------------------------------ |
| Orquestador con `CLAUDE.md`                      | ✅     | [`CLAUDE.md`](CLAUDE.md) (sección 5)                                                       |
| Subagente Develop                                | ✅     | [`.claude/agents/develop.md`](.claude/agents/develop.md)                                   |
| Subagente Testing con DIRECTRICES                | ✅     | [`.claude/agents/testing.md`](.claude/agents/testing.md) (D1–D24)                          |
| Supabase (plan gratuito)                         | ✅     | Proyecto en `eu-north-1`; esquema en [`supabase/migrations/`](supabase/migrations/)        |
| Vercel (plan gratuito, URL pública)              | ✅     | <https://facturacion-ia-five.vercel.app/>, sin Deployment Protection                       |
| Sin claves en el repositorio                     | ✅     | `.env*` está en `.gitignore`; solo se versiona [`.env.example`](.env.example), sin valores |
| Login opcional con credenciales para evaluadores | ✅     | No hacen falta: cuenta demo anónima de un clic                                             |

---

## Ejecutarlo en local

### Requisitos

- Node.js: el proyecto no fija versión; Next.js 16.4.6 exige `>=20.9.0`.
- Un proyecto propio de Supabase (el plan gratuito basta).

### Pasos

1. Instala las dependencias:

   ```bash
   npm install
   ```

2. Copia las variables de entorno y rellénalas con la URL y la clave publishable de tu proyecto de Supabase:

   ```bash
   cp .env.example .env.local
   ```

   ```
   NEXT_PUBLIC_SUPABASE_URL=
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
   ```

   Solo se usa la clave pública (publishable). Nunca hace falta la `service_role`.

3. Vincula la CLI de Supabase con tu proyecto y aplica el esquema:

   ```bash
   npx supabase login
   npx supabase link --project-ref <id-de-tu-proyecto>
   npm run migration
   ```

   `npm run migration-list` compara las migraciones locales con las remotas.

4. En el panel de Supabase (Authentication), **activa los anonymous sign-ins**. Deja activado "Confirm email" (D-A3): así nadie puede crear cuentas permanentes con la clave pública.

5. Arranca el servidor de desarrollo y abre <http://localhost:3000>:

   ```bash
   npm run dev
   ```

### Comprobaciones

```bash
npm test            # 934 tests unitarios de Vitest
npm run lint        # ESLint
npx tsc --noEmit    # comprobación de tipos
npm run build       # build de producción (lo mismo que ejecuta Vercel)
npm run test:e2e    # 6 tests e2e de Playwright (5 de escritorio y 1 de móvil)
```

Los e2e cubren el acceso demo, clientes, presupuesto → factura, el ciclo de la factura con el panel, PDF y WhatsApp, y el responsive en móvil (Pixel 7 emulado). Antes de lanzarlos:

- La primera vez, instala el navegador con `npx playwright install chromium`.
- Cada ejecución crea 6 usuarios demo reales en tu Supabase y los borra con "Salir". Supabase permite 30 registros anónimos por hora y por IP.
- `webServer` hace build y start en el puerto 3000: cierra antes cualquier `npm run dev`.
- Contra producción: `BASE_URL=https://facturacion-ia-five.vercel.app npm run test:e2e`.
- `npx playwright show-report` abre el informe HTML de la última ejecución.

Si cambias el esquema, `npm run types` regenera `src/types/database.ts`.

---

## Fuera de alcance y limitaciones

- **No incluido en el MVP:** facturas rectificativas, Verifactu/TicketBAI, envío por email, pagos parciales, facturación parcial de un presupuesto (hay un aviso "Facturación parcial: próximamente"), facturas recurrentes y multiempresa.
- **Descartado del alcance (D-D6):** el presupuesto generado con IA y la exportación a CSV. La única integración es WhatsApp, simulada con `wa.me` y sin la API de WhatsApp Business.
- **Clientes:** solo NIF, NIE y CIF españoles (se valida el formato, no el dígito de control); sin clientes extranjeros ni borrado de clientes (D-B11, D-B12).
- **Compartir el PDF en macOS:** se abre la hoja de compartir del sistema, y WhatsApp solo aparece si la app de escritorio tiene activada su extensión (WhatsApp Web no puede aparecer). Donde el navegador no permite compartir archivos, queda el enlace `wa.me` solo con texto.

---

## Mejoras posibles

- **CAPTCHA (Turnstile) en "Probar la demo"**, además del límite de Supabase de 30 registros anónimos por hora y por IP (D-A5).
- **`error.tsx` en español** en el área privada, con "Reintentar", en lugar de la pantalla genérica de Next.
- **Filtros en `/facturas`** (`?estado=vencida`) para que las tarjetas del panel lleven a la lista filtrada.
- **`check (btrim(address) <> '')`** en clientes y emisor, para impedir direcciones vacías insertadas por la API.
- **Unificar lo duplicado** entre presupuestos y facturas en `components/documents/` (badge, tabla de líneas, resumen).
- **Nombre accesible en las tarjetas del panel (`StatCard`)**, para localizarlas por rol en los tests e2e en lugar de por `dt`/`dd`.
- **Objetivo táctil mayor en los enlaces de texto** ("Volver a…", "Editar" en las tarjetas), que hoy miden unos 20 px de alto.
- **Hook `Stop` en Develop** que ejecute `tsc` y `lint` automáticamente al terminar cada encargo.

---

## Contacto

Adrián Cano · [adricano295@gmail.com](mailto:adricano295@gmail.com) · +34 622 315 128
