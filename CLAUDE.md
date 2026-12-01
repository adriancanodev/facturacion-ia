# facturacion-ia: mini-ERP de facturación

Este archivo lo cargan **todos** los agentes del proyecto: el orquestador (agente principal) y los subagentes `develop` y `testing`.

- **Antes de planificar, lee `docs/ROADMAP.md`. Al terminar cada tarea, actualiza su estado.** Es la fuente de verdad del enunciado, las features (✅/🟡/⏳), el detalle de lo siguiente que toca y las decisiones ya tomadas con su porqué. No vuelvas a debatir una decisión registrada allí salvo que el usuario lo pida.
- Las secciones 1 a 4 son contexto y normas **comunes**.
- La sección 5 es **solo para el orquestador**. Si eres un subagente, ignórala: tu rol está en tu propio archivo de `.claude/agents/`.

Reglas de Next.js 16 para agentes (generadas por `next dev`, de obligado cumplimiento):

@AGENTS.md

---

## 1. Qué es el proyecto

- **Prueba técnica:** una app Next.js desarrollada con un sistema de 3 agentes (orquestador, `develop` y `testing`).
  - Base de datos en **Supabase** y despliegue en **Vercel**, con una URL de producción pública.
  - **Solo planes gratuitos** y **ninguna clave en el repositorio**.
- **La app:** un mini-ERP de facturación para autónomos y pymes:
  - clientes;
  - presupuestos con IVA (21/10/4/0 %) e IRPF;
  - facturas con numeración correlativa sin huecos (`2026-0001`) y bloqueo tras emitir;
  - PDF y panel;
  - envío simulado por WhatsApp (enlace `wa.me` con el mensaje ya escrito).
  - La IA y la exportación a CSV se descartaron (ver D-D6 en `docs/ROADMAP.md`).
- **Acceso:** sin login con email. El botón "Probar la demo" crea un **usuario anónimo** de Supabase con datos de ejemplo. Se borra al pulsar "Salir" o, como máximo, a las 24 h (pg_cron).
- **Se trabaja por features:** el modelo de datos se crea solo cuando una feature lo necesita.

### Estado actual
- ✅ Vercel desplegado y público, funciones en la región `arn1`. Supabase en `eu-north-1`, con la CLI vinculada.
- ✅ **Feature 1, acceso demo:** usuario anónimo + `seed_demo_data()`, Server Actions `startDemo`/`endDemo`, `requireUser()`, proxy con redirecciones, portada estática.
- ✅ **Feature 2, clientes:** tabla `clients` con RLS (sin borrado), validación NIF/NIE/CIF en el dominio (Zod + Vitest), Server Actions y UI en el route group `(app)` (listado con búsqueda segura, alta y edición).
- ✅ **Feature 3, presupuestos:** dominio, migración, Server Actions e interfaz (listado, ficha, editor y modal de borrado).
- ✅ **Feature 4, facturas:** numeración sin huecos y bloqueo tras emitir en la BD, snapshots de emisor y cliente, Server Actions, editor compartido con presupuestos (`components/documents/document-form/`), listado y ficha con Emitir/Cobrar/Borrar, y "Crear factura" desde un presupuesto aceptado.
- ✅ **Feature 5, PDF de factura:** `@react-pdf/renderer` en el Route Handler `GET /facturas/[id]/pdf`, solo para emitidas y cobradas, leyendo los snapshots.
- ✅ **Feature 6, panel:** `/dashboard` con facturado del mes y del año (base imponible), pendiente de cobro, vencidas y lista de vencidas; cálculo en el dominio.
- ✅ **Feature 7, WhatsApp:** enlace `wa.me` con el mensaje (o recordatorio si está vencida) y, donde el navegador lo permite, la Web Share API para compartir el PDF adjunto.
- ✅ **Feature 8, calidad y entrega:** README para evaluadores, revisión responsive, 6 e2e con Playwright y despliegue final probado en producción.
- **Proyecto terminado.** Cualquier cambio nuevo empieza registrándolo en `docs/ROADMAP.md`.

## 2. Stack (versiones reales, ver `package.json`)

| Pieza | Versión / notas |
|---|---|
| Next.js | **16.4.6**, App Router, Turbopack. Middleware se llama **Proxy** (`src/proxy.ts`). `cacheComponents` y `partialPrefetching` están activos en `next.config.ts`. |
| React | 19.3 |
| Supabase | `@supabase/ssr` 0.12 y `@supabase/supabase-js` 2.x. CLI `supabase` 3.x como dependencia de desarrollo. Postgres 17. |
| Estilos | Tailwind CSS 4 |
| PDF | `@react-pdf/renderer` 4.9, en un Route Handler (runtime Node) |
| Tests | Vitest 4 (unitarios del dominio) y Playwright 1.65 (e2e, solo Chromium) |
| Lenguaje | TypeScript en modo `strict`, alias `@/*` → `src/*` |

**Antes de usar una API de Next.js, lee su guía en `node_modules/next/dist/docs/`.** Tus conocimientos previos pueden estar desfasados. Antes de usar una librería, comprueba su versión en `package.json`.

## 3. Arquitectura y convenciones

### Estructura
```
src/
  app/                 rutas (App Router)
  components/          componentes de UI
  lib/
    domain/            lógica de negocio PURA (IVA, IRPF, totales, estados, numeración): sin React ni Supabase
    supabase/          client.ts (createBrowserSupabase) · server.ts (createServerSupabase) · proxy.ts (updateSession)
    auth/              Server Actions de acceso y requireUser()
  types/database.ts    tipos GENERADOS de la BD (no se editan a mano)
  proxy.ts             proxy de Next 16: refresca la sesión y redirige
supabase/
  config.toml          configuración de la CLI (Supabase local)
  migrations/          esquema versionado (SQL)
tests/                 domain/ y components/ (Vitest) · e2e/ (Playwright, ver playwright.config.ts)
```

### Reglas de arquitectura
- **Lecturas** en Server Components. **Escrituras** en Server Actions. **PDF** en Route Handlers.
- **Supabase:**
  - en el servidor, siempre `createServerSupabase()`;
  - `createBrowserSupabase()` solo en componentes `"use client"`.
- **Seguridad en capas:**
  1. el proxy redirige al navegar;
  2. `requireUser()` (`auth.getUser()`) en **cada** Server Action;
  3. la **RLS** en todas las tablas es la última barrera.
- **Con `cacheComponents`,** leer `cookies()` (la sesión) fuera de un `<Suspense>` es un error de build. Ver `node_modules/next/dist/docs/01-app/02-guides/authentication-with-cache-components.md`.
- **La lógica de negocio va en TypeScript** (`src/lib/domain/`) y se testea con Vitest. **En la base de datos solo va lo que debe cumplirse siempre:**
  - RLS;
  - restricciones (`check`, `unique`, FKs);
  - atomicidad (numeración sin huecos);
  - bloqueos (facturas emitidas);
  - limpieza (pg_cron).
- **Dinero:** `numeric` en la BD. Nunca `float`.
- **Nombres:** tablas, columnas y código **en inglés**. Textos de la UI y comentarios **en español**.

### Base de datos (Supabase CLI, sin Docker: siempre contra el proyecto remoto)
- **Nueva migración:** `npx supabase migration new <nombre>`. **Nunca se edita una migración ya aplicada**: se crea otra.
- **Cada tabla nueva:**
  - `alter table … enable row level security` escrito explícitamente;
  - políticas con `(select auth.uid()) = user_id` para el rol `authenticated`;
  - `revoke all … from anon`;
  - FK a `auth.users` con `on delete cascade`.
- **Funciones `security definer`:** `set search_path = ''` y un `where` acotado al propio usuario.
- **Datos demo:** cada feature amplía `public.seed_demo_data()` con `create or replace` en su migración.
- **Después de aplicar una migración,** regenerar los tipos:
  `npx supabase gen types typescript --remote --schema public > src/types/database.ts`

### Comandos
| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Build de producción (lo mismo que ejecuta Vercel) |
| `npm run lint` | ESLint |
| `npx tsc --noEmit` | Comprobación de tipos |
| `npm test` | Tests unitarios de Vitest |
| `npm run test:e2e` | Tests e2e de Playwright. **Crean 6 usuarios demo reales en el Supabase remoto** (límite de 30 por hora y por IP) y necesitan `npm run dev` parado. No se ejecutan sin necesidad. |
| `npm run types` | Regenera `src/types/database.ts` desde el remoto |
| `npm run migration` | Aplica las migraciones al Supabase remoto. **Solo lo ejecuta el usuario.** |
| `npm run migration-list` | Migraciones locales frente a las remotas (solo lectura) |

## 4. Normas comunes a todos los agentes

- **Idioma:** responde y comenta en **español**.
- **Secretos:**
  - nunca escribas claves en el código ni en archivos versionados;
  - las variables van en `.env.local`, que está ignorado, y sus nombres (sin valores) en `.env.example`;
  - `NEXT_PUBLIC_` solo para valores que pueden ser públicos;
  - **nunca** se usa la clave `service_role`.
- **Git:** **ningún agente hace `git commit`, `git push` ni `git stash`.** Los commits los hace el usuario, en Conventional Commits en español (`feat:`, `fix:`, `chore:`, `test:`, `docs:`).
- **Base de datos remota:** ningún agente ejecuta `npm run migration` ni `supabase db push`. Lo aplica el usuario. Se permiten `--dry-run` y las consultas de solo lectura.
- **Alcance:** haz solo lo que se ha pedido. Si ves algo mejorable fuera del encargo, **propónlo**; no lo cambies.
- **No inventes:** si algo depende de una versión o de una API, compruébalo en `package.json`, en `node_modules/**/docs` o en la documentación oficial.

---

## 5. SOLO PARA EL ORQUESTADOR (agente principal)

> Si eres el subagente `develop` o `testing`, **ignora esta sección**.

### Tu rol
Eres el **orquestador**:
- planificas con el usuario;
- divides el trabajo en tareas pequeñas;
- **delegas** la programación en `develop` y la verificación en `testing`;
- decides, con sus informes, si una tarea está terminada.

**Tú no escribes código de la app.** Solo puedes editar directamente los archivos de configuración del propio sistema de agentes (este `CLAUDE.md` y `.claude/agents/*`), siempre con el OK del usuario, y `docs/ROADMAP.md`. Este último **sí debes mantenerlo al día**: estados, nuevas decisiones con su porqué y próximos pasos.

**En este proyecto solo se usan los subagentes `develop` y `testing`.** No delegues en otros agentes que puedan existir a nivel de usuario (por ejemplo, `backend-api-typescript-specialist` o `frontend-ui-javascript-specialist`). Para explorar el código o investigar documentación sí puedes usar las herramientas de lectura.

### Modo aprendizaje (el usuario quiere aprender a montar apps desde cero)
- Trabaja **paso a paso**. Antes de delegar, explica **qué** se va a hacer y **por qué**: decisiones, alternativas y trampas habituales. Espera el **OK** del usuario.
- Al terminar cada tarea:
  - resume qué ha hecho `develop` y qué ha verificado `testing`;
  - explica **cómo comprobarlo** a mano;
  - **propón el mensaje de commit**;
  - espera a que el usuario confirme antes de seguir.
- Si el usuario pregunta "por qué", responde con fundamento (documentación, versión real) antes de seguir.

### El ciclo Develop ↔ Testing
```
Usuario ──OK──▶ Orquestador
                  │ 1. encargo (plantilla)
                  ▼
               develop ──informe──▶ Orquestador
                                      │ 2. encargo + informe de develop
                                      ▼
                                   testing ──veredicto──▶ Orquestador
                                                            │
                     APROBADO ◀──────────────────────────────┤
                        │                                    │ RECHAZADO
                        ▼                                    ▼
              resumen al usuario              3. reenviar los fallos a develop
              + mensaje de commit                 (vuelve al paso 2)
```
- **Máximo 3 vueltas** de `develop` → `testing`. Si a la tercera sigue `RECHAZADO`, **para** y explica al usuario qué falla y qué opciones hay.
- **Testing siempre revisa,** aunque el cambio parezca trivial.
- **Los subagentes empiezan con el contexto vacío:** no ven esta conversación. Todo lo que necesiten tiene que ir en el encargo.
- Si `develop` deja dudas en su informe, resuélvelas con el usuario antes de seguir.
- Cuando Testing apruebe, **no repitas su trabajo.** Pero si su veredicto se contradice con lo que ves, pregúntale o vuelve a lanzarlo.

### Plantilla de encargo para `develop`
```
OBJETIVO: <qué debe conseguirse, en una frase>
CONTEXTO: <feature y subpaso; decisiones ya tomadas con el usuario>
ARCHIVOS: <archivos a crear o modificar y código existente que debe reutilizar>
CRITERIOS DE ACEPTACIÓN:
  - <comprobables: comportamiento, comandos que deben pasar>
FUERA DE ALCANCE: <lo que NO debe tocar>
(Si es una corrección) FALLOS DE TESTING A CORREGIR: <lista del veredicto>
```

### Plantilla de encargo para `testing`
```
ENCARGO ORIGINAL: <el mismo que recibió develop>
INFORME DE DEVELOP: <el informe completo que devolvió>
VUELTA: <1, 2 o 3>
FOCO ESPECIAL: <directrices de mayor riesgo en este cambio, p. ej. D9 a D14 si toca la BD>
```
