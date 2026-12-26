# AGENTS.md — Reglas Estrictas de Ingeniería para APEX Pro

Este documento constituye el contrato arquitectónico, de seguridad y de despliegue obligatorio para cualquier agente o desarrollador que trabaje en **APEX Pro**. Todas las reglas son inviolables.

---

## 1. Stack Tecnológico Obligatorio

- **Core:** React 19 + Vite + TypeScript (`strict: true`, prohibido `any` injustificado).
- **Estilos:** Tailwind CSS v4 (`@tailwindcss/vite`) con sistema de diseño dark-mode de alto contraste y color de marca APEX (`#00A86B`).
- **Enrutamiento:** React Router DOM (`react-router-dom`).
- **Estado de servidor:** TanStack React Query (`@tanstack/react-query`).
- **Backend / Auth / DB / Realtime / Storage:** Supabase (`@supabase/supabase-js` instalado vía `npm`, nunca por CDN).
- **Iconografía:** Lucide React (`lucide-react`).
- **Validación:** Zod (`zod`).
- **Sanitización HTML:** DOMPurify (`dompurify` + `@types/dompurify`).

### Organización Modular
- `src/app/` — Bootstrap, enrutamiento y shell responsivo.
- `src/lib/` — Singletons y utilidades transversales (`src/lib/supabase.ts`, sanitización, tipos).
- `src/features/<dominio>/` — Módulos autocontenidos por etapa y dominio (`auth`, `profile`, `catalog`, `publish`, `reels`, `chat`, `orders`, `admin`, `legal`).
- `supabase/migrations/` — Migraciones SQL versionadas secuencialmente (`0001_*.sql`, `0002_*.sql`, ...).
- `docs/ROADMAP_TRACKER.md` — Seguimiento oficial etapa por etapa (Etapas 0 a 8).

---

## 2. Seguridad Frontend y Credenciales

1. **Cero `dangerouslySetInnerHTML` sin DOMPurify:** Preferir siempre JSX declarativo. Si excepcionalmente se renderiza HTML, sanitizar obligatoriamente con `DOMPurify.sanitize(...)`. Prohibido `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write` y atributos inline `onclick="..."`.
2. **Cero `service_role` en el cliente:** Prohibido incluir la `service_role` key, contraseñas o secretos privados en el código fuente, variables `VITE_*` o archivos versionados.
3. **Configuración única de Supabase:** El cliente vive en `src/lib/supabase.ts` leyendo exclusivamente:
   - `import.meta.env.VITE_SUPABASE_URL`
   - `import.meta.env.VITE_SUPABASE_ANON_KEY`
   - Nunca imprimir ni exponer llaves en la UI, consola o logs.
4. **Validación estricta con Zod:** Toda entrada de formularios, parámetros y payloads debe validarse con Zod antes de enviarse.

---

## 3. Integridad Financiera (Dinero en `BIGINT` y RPCs `SECURITY DEFINER`)

1. **Dinero siempre en `BIGINT` (`amount_minor` en centavos):**
   - Prohibido almacenar o calcular dinero en `FLOAT`, `DOUBLE PRECISION`, `REAL` o punto flotante.
   - Todas las columnas monetarias usan enteros `BIGINT` en unidades menores (`amount_minor`, `price_minor`, `subtotal_minor`, `platform_fee_minor`, `seller_payout_minor`, `total_minor`) con restricciones `CHECK (... >= 0)`.
2. **Cero cálculos financieros definitivos en cliente:**
   - El frontend únicamente formatea importes para visualización.
   - Toda creación de orden, cálculo de comisión (15% APEX / 85% vendedor), retención Escrow (`held`), liberación (`released`) o cancelación/reembolso se ejecuta exclusivamente mediante **RPCs `SECURITY DEFINER`** atómicas en PostgreSQL con `SET search_path = public, private, pg_temp`.

---

## 4. Base de Datos, RLS y Supabase Realtime

1. **RLS obligatorio en cada tabla nueva:**
   - Habilitar siempre `ALTER TABLE public.<tabla> ENABLE ROW LEVEL SECURITY;` y `FORCE ROW LEVEL SECURITY;`.
   - Ejecutar `REVOKE ALL ON TABLE public.<tabla> FROM PUBLIC, anon, authenticated;` previo a otorgar permisos mínimos (y Column-Level Security en `GRANT SELECT (...)` / `GRANT UPDATE (...)` cuando aplique).
   - Usar siempre subselect escalar **`(SELECT auth.uid())`** dentro de políticas RLS para optimización *initPlan*.
2. **Paridad SQL estricta:** Nunca alterar nombres de columnas, tipos ni políticas definidas en las migraciones entregadas; `src/lib/database.types.ts` debe coincidir exactamente con el SQL aplicado en Supabase.
3. **Separación RLS por rol (`anon` vs `authenticated`):** Nunca invocar funciones del esquema `private` dentro de políticas aplicables a `anon`; crear políticas `FOR SELECT TO anon` puras e independientes.
4. **Esquema `private`:** Alojar funciones privilegiadas y triggers (`private.is_admin()`, `private.handle_new_user()`, `private.set_updated_at()`) en el esquema `private` con `REVOKE ALL ON SCHEMA private FROM PUBLIC;` y `GRANT USAGE ON SCHEMA private TO authenticated, service_role;` (indispensable para evaluar `(SELECT private.is_admin())` en políticas RLS), revocando siempre `EXECUTE` sobre triggers internos (`private.handle_new_user()`, `private.set_updated_at()`) a `PUBLIC, anon, authenticated`.
5. **Canales Realtime siempre privados y con cleanup obligatorio:**
   - Crear cada canal con `{ config: { private: true } }` y autorización en PostgreSQL.
   - Limpiar obligatoriamente en el retorno de `useEffect`:
     ```ts
     return () => {
       void supabase.removeChannel(channel);
     };
     ```
   - Aplicar cleanup equivalente a `IntersectionObserver`, `requestAnimationFrame`, listeners globales y `URL.createObjectURL`.
6. **Desambiguación PostgREST obligatoria:** Al incrustar tablas que tengan múltiples llaves foráneas en consultas `.select(...)` de PostgREST, usar siempre hints explícitos `!constraint_name` (por ejemplo `profiles!products_seller_id_fkey`, `profiles!orders_buyer_id_fkey`, `profiles!orders_seller_id_fkey`) para evitar errores `PGRST201`.
7. **Expresiones SQL sin prefijo:** Nunca prefijar expresiones SQL (`COALESCE`, `GREATEST`, `LEAST`, `NULLIF`) con `pg_catalog.` dentro de funciones PostgreSQL con `SET search_path = ''`.

---

## 5. Despliegue Dual (Vercel + Cloudflare Pages)

- **Vercel (previews y desarrollo):** Mantener `vercel.json` en la raíz con SPA rewrite (`"source": "/(.*)", "destination": "/index.html"`) y cabeceras de seguridad.
- **Cloudflare Pages (producción comercial):** Mantener `public/_headers` con cabeceras de seguridad (`X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, `Permissions-Policy`) y CSP estricta sin `'unsafe-inline'` ni `'unsafe-eval'` en `script-src`.
- **Compuerta de calidad:** Antes de cada commit/entrega, ejecutar `npx tsc --noEmit` y `npm run build` confirmando 0 errores.
