# AGENTS.md — Reglas Inviolables de Ingeniería para APEX Pro

Este documento establece el contrato técnico, arquitectónico y de seguridad obligatorio para cualquier desarrollador o agente que contribuya a **APEX Pro**. Estas reglas son inviolables.

---

## 1. Arquitectura por Dominios y Stack Obligatorio

### Stack Tecnológico
- **Core:** React + Vite + TypeScript (`strict: true`, prohibido `any` injustificado).
- **Estilos:** Tailwind CSS v4 (`@tailwindcss/vite`) con tokens de marca APEX (`#00A86B` primario, modo oscuro de alto contraste por defecto).
- **Enrutamiento:** React Router DOM (`react-router-dom`).
- **Estado de servidor:** TanStack React Query (`@tanstack/react-query`).
- **Validación:** Zod (`zod`).
- **Iconografía:** Lucide React (`lucide-react`).
- **Sanitización HTML:** DOMPurify (`dompurify` + `@types/dompurify`).
- **Backend / Auth / DB / Realtime / Storage:** Supabase (`@supabase/supabase-js` instalado vía `npm`, nunca por CDN).

### Arquitectura por Dominios (`src/features/`)
Toda funcionalidad de producto debe organizarse de forma modular bajo `src/features/<dominio>/` (por ejemplo: `src/features/auth/`, `src/features/profile/`, `src/features/legal/`, `src/features/catalog/`, `src/features/reels/`, `src/features/chat/`, `src/features/orders/`):
- `src/app/` — Bootstrap de aplicación, router, providers globales y `AppShell.tsx`.
- `src/lib/` — Singletons y utilidades transversales (ej. `src/lib/supabase.ts`, sanitización, formateadores).
- `src/features/<dominio>/` — Componentes, hooks, esquemas Zod, tipos y consultas propias del dominio.

---

## 2. Seguridad Frontend y Prevención de XSS

1. **Prohibido usar `dangerouslySetInnerHTML` sin sanitizar previamente con `DOMPurify.sanitize(...)`.** Preferir siempre renderizado declarativo con JSX.
2. **Prohibido usar `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write` o manejadores inline (`onclick="..."`).**
3. **Validación estricta de entradas:** Toda entrada de usuario (formularios, parámetros de ruta, respuestas externas) debe validarse con esquemas **Zod**.
4. **Control de acceso en UI = UX, nunca seguridad:** `ProtectedRoute` mejora la experiencia de usuario, pero la autorización real siempre vive en PostgreSQL (RLS, Column-Level Security y RPCs).

---

## 3. Credenciales y Configuración de Supabase

1. **Prohibido incluir la `service_role` key** (ni ninguna credencial privada, secreto de pasarela o token privilegiado) en el cliente, en variables `VITE_*` o en archivos versionados.
2. **Prohibido hardcodear URLs o llaves de Supabase en el código fuente.**
3. El cliente de Supabase vive en un único módulo singleton ([`src/lib/supabase.ts`](src/lib/supabase.ts)) leyendo exclusivamente:
   - `import.meta.env.VITE_SUPABASE_URL`
   - `import.meta.env.VITE_SUPABASE_ANON_KEY`
4. Si falta cualquiera de estas variables, la aplicación debe mostrar un error explícito y claro sin filtrar secretos.
5. Mantener `.env.example` actualizado con valores vacíos y `.env` / `.env.local` excluidos en `.gitignore`.

---

## 4. Integridad Financiera (Dinero en `BIGINT` y Cero Cálculos en Frontend)

1. **Dinero siempre en `BIGINT` (`amount_minor`):**
   - Prohibido usar `FLOAT`, `DOUBLE PRECISION`, `REAL` o aritmética de punto flotante para almacenar o calcular dinero.
   - Todo importe monetario en base de datos se almacena en unidades menores enteras (centavos) en columnas `BIGINT` (`amount_minor`, `unit_price_minor`, `subtotal_minor`, `platform_fee_minor`, `seller_payout_minor`, `total_minor`) con restricciones `CHECK (... >= 0)`.
2. **Cero cálculos financieros definitivos en frontend:**
   - Prohibido calcular en el cliente precios finales, comisiones (15% APEX / 85% vendedor), impuestos, retenciones Escrow o estados de pago definitivos.
   - Toda creación de órdenes, cobro, retención (`held`), liberación (`released`), reembolso o cancelación debe ejecutarse mediante **RPCs `SECURITY DEFINER`** atómicas en PostgreSQL fijando `SET search_path = public, private, pg_temp`.
3. **Prohibido mutar directamente desde el cliente** columnas sensibles como `user_roles.role`, `profiles.is_verified`, `orders.status` o `orders.total_minor`.

---

## 5. Migraciones SQL, RLS y Column-Level Security

1. **Todo cambio de esquema debe versionarse** secuencialmente en `supabase/migrations/000X_descripcion.sql`. No aplicar cambios manuales no versionados.
2. **RLS obligatorio en toda tabla nueva:**
   - Habilitar siempre `ALTER TABLE public.<tabla> ENABLE ROW LEVEL SECURITY;` y `FORCE ROW LEVEL SECURITY;`.
   - Aplicar principio de mínimo privilegio con `REVOKE ALL ON TABLE public.<tabla> FROM PUBLIC, anon, authenticated;` y otorgar únicamente permisos granulares (y Column-Level Security en `GRANT SELECT (...)` / `GRANT UPDATE (...)` cuando aplique).
   - Envolver siempre `auth.uid()` y `auth.jwt()` en subselect escalar **`(SELECT auth.uid())`** dentro de las políticas RLS para optimización *initPlan* en PostgreSQL.
3. **Funciones internas y triggers en esquema `private`:**
   - Mantener funciones privilegiadas auxiliares (`private.is_admin()`, `private.handle_new_user()`, etc.) dentro del esquema `private` con acceso revocado a `PUBLIC, anon, authenticated`.

---

## 6. Supabase Realtime

1. **Todo canal Realtime debe ser privado:** crear siempre los canales con `{ config: { private: true } }` y autorización validada en PostgreSQL.
2. **Limpieza obligatoria en `useEffect`:** toda suscripción Realtime debe liberar su canal en el cleanup de React:
   ```ts
   return () => {
     void supabase.removeChannel(channel);
   };
   ```
3. Aplicar el mismo cleanup estricto a listeners de eventos, `IntersectionObserver`, `requestAnimationFrame` y `URL.createObjectURL`.

---

## 7. Despliegue Dual (Vercel + Cloudflare Pages)

- **Vercel:** Mantener `vercel.json` en la raíz con rewrite SPA (`"source": "/(.*)", "destination": "/index.html"`) y cabeceras de seguridad.
- **Cloudflare Pages:** Mantener `public/_headers` con cabeceras de seguridad (`X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`) y CSP estricta sin `'unsafe-inline'` en `script-src`.
- Toda entrega debe pasar `npx tsc --noEmit` y `npm run build` sin errores.
