# APEX Pro — Roadmap Tracker (Etapas 0 a 8)

Documento de control oficial para construir **APEX Pro** de forma incremental, verificable y segura. Cada etapa se cierra únicamente cuando cumple su **Frontend**, **Migración SQL** y **Criterio de Verificación**.

---

## Resumen de Estado

| Etapa | Nombre | Estado | Migración SQL |
| :---: | :--- | :---: | :--- |
| **0** | Fundación Limpia y Diagnóstico | ✅ Completada | N/A (conectividad base) |
| **1** | Identidad, Auth OAuth, RBAC y Perfil | ⏳ Pendiente | `0001_core_auth_roles.sql` |
| **2** | Catálogo de Productos, Búsqueda y Categorías | ⏳ Pendiente | `0002_catalog_products.sql` |
| **3** | Publicación Multimedia y Recortador de Video | ⏳ Pendiente | `0003_storage_product_media.sql` |
| **4** | Reels Verticales y Carrusel de Descubrimiento | ⏳ Pendiente | `0004_reels_discovery_indexes.sql` |
| **5** | Chat Privado en Tiempo Real y Adjuntos | ⏳ Pendiente | `0005_private_chat_realtime.sql` |
| **6** | Carrito, Checkout Atómico y Escrow (`BIGINT`) | ⏳ Pendiente | `0006_orders_escrow_rpcs.sql` |
| **7** | Panel Administrativo, Moderación y Auditoría | ⏳ Pendiente | `0007_admin_moderation_audit.sql` |
| **8** | Endurecimiento Final, QA y Producción Comercial | ⏳ Pendiente | `0008_hardening_rls_audit.sql` |

---

## Etapa 0 — Fundación Limpia y Diagnóstico ✅

- **Frontend:**
  - [x] Proyecto limpio con React 19 + Vite + TypeScript (`strict: true`) + Tailwind CSS v4 (`@tailwindcss/vite`), React Router DOM, TanStack React Query, `@supabase/supabase-js`, Lucide React, Zod y DOMPurify.
  - [x] Sistema de diseño base dark-mode en `src/index.css` con verde APEX (`#00A86B`), tipografía limpia y variables CSS.
  - [x] Cliente singleton `src/lib/supabase.ts` leyendo `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` sin exponer secretos.
  - [x] Pantalla inicial `src/App.tsx` ("APEX Pro — Etapa 0 Activa") con panel de diagnóstico en vivo (variables de entorno + latencia/conectividad de red con Supabase) y resumen visual de Etapas 0 a 8.
- **Configuración y Despliegue Dual:**
  - [x] `AGENTS.md`, `docs/ROADMAP_TRACKER.md`, `.gitignore` y `.env.example`.
  - [x] `vercel.json` (SPA rewrite `/(.*) -> /index.html`) y `public/_headers` (CSP estricta para Cloudflare Pages).
- **Migración SQL:**
  - [x] No requerida en Etapa 0 (proyecto Supabase limpio validado mediante health check HTTP).
- **Criterio de Verificación:**
  - [x] `npx tsc --noEmit` y `npm run build` finalizan con 0 errores.
  - [x] Despliegue automático en Vercel desde `main` mostrando el estado en vivo de configuración y conectividad con Supabase sin revelar llaves.

---

## Etapa 1 — Identidad, Auth OAuth, RBAC y Perfil ⏳

- **Frontend:**
  - [ ] `src/features/auth/`: `AuthProvider`, `ProtectedRoute`, `/auth` (Google OAuth PKCE, login/registro con Zod, recuperación de contraseña) y `/auth/callback`.
  - [ ] `src/app/AppShell.tsx`: layout responsivo con barra superior, sidebar en escritorio y barra inferior móvil fija (Inicio, Explorar, Reels, Publicar, Chat, Perfil).
  - [ ] `src/features/profile/`: vista `/perfil` leyendo `public.profiles` y `public.user_roles`, permitiendo editar únicamente `username`, `full_name`, `bio` y `city` con Zod.
  - [ ] `src/features/legal/`: rutas públicas `/terminos` y `/privacidad` para verificación de Google OAuth.
- **Migración SQL (`supabase/migrations/0001_core_auth_roles.sql`):**
  - [ ] Esquema `private` con `private.is_admin()`, `private.set_updated_at()` y `private.handle_new_user()`.
  - [ ] Tabla `public.user_roles` (`ENABLE` + `FORCE ROW LEVEL SECURITY`, `REVOKE ALL`, solo `SELECT` de rol propio/admin con `(SELECT auth.uid())`).
  - [ ] Tabla `public.profiles` con Column-Level Security (`GRANT SELECT` excluyendo `email` público y `GRANT UPDATE (username, full_name, bio, city)`).
  - [ ] Trigger `on_auth_user_created` en `auth.users`.
- **Criterio de Verificación:**
  - [ ] Login con Google y con correo crean automáticamente filas en `profiles` y `user_roles` (`user`).
  - [ ] Editar `username`, `full_name`, `bio` y `city` guarda correctamente; cualquier intento cliente de mutar `role` o `is_verified` falla en PostgreSQL.

---

## Etapa 2 — Catálogo de Productos, Búsqueda y Categorías ⏳

- **Frontend:**
  - [ ] `src/features/catalog/`: página `/explorar` con búsqueda con debounce, filtro por categoría, estado vacío/carga y tarjetas limpias.
  - [ ] Vista `/producto/:id` con galería foto/video, descripción segura en JSX, formateo de precios desde `price_minor` y CTA a carrito/chat.
  - [ ] Llamada a RPC para registrar vista sin mutaciones directas sobre `products`.
- **Migración SQL (`supabase/migrations/0002_catalog_products.sql`):**
  - [ ] Tabla `public.products` con `price_minor BIGINT NOT NULL CHECK (price_minor > 0)`, `category`, `status`, `images`, `videos`, `views` e índices.
  - [ ] Tabla `public.user_events` para historial de vistas/recomendaciones.
  - [ ] RLS obligatoria (`REVOKE ALL`, `(SELECT auth.uid())`) y RPC `SECURITY DEFINER` `public.record_product_view(p_product_id UUID)`.
- **Criterio de Verificación:**
  - [ ] Búsqueda y filtros responden correctamente sin inyección de comodines; las vistas se incrementan solo vía RPC y ningún usuario puede editar productos de otro vendedor.

---

## Etapa 3 — Publicación Multimedia y Recortador de Video ⏳

- **Frontend:**
  - [ ] `src/features/publish/`: formulario `/publicar` protegido con validación Zod y gestión hasta 10 medios (imágenes + videos).
  - [ ] Recortador de video en cliente (`<canvas>` + `MediaRecorder`, ventana `15s–90s`, `PointerEvents` táctil/escritorio, cleanup de `URL.createObjectURL` y `rAF`).
  - [ ] Listado de "Mis publicaciones" con edición y archivado.
- **Migración SQL (`supabase/migrations/0003_storage_product_media.sql`):**
  - [ ] Bucket `product-media` con límites de tamaño y MIME permitidos.
  - [ ] Políticas RLS en `storage.objects` restringiendo escritura/borrado al prefijo `(SELECT auth.uid())::text`.
- **Criterio de Verificación:**
  - [ ] Un vendedor puede recortar un video en móvil y escritorio, subir imágenes/video y editar su producto sin fugas de memoria ni permisos sobre archivos de terceros.

---

## Etapa 4 — Reels Verticales y Carrusel de Descubrimiento ⏳

- **Frontend:**
  - [ ] `src/features/reels/`: feed vertical `/reels` (`scroll-snap-type: y mandatory`, `IntersectionObserver`, barra de progreso con cleanup de `rAF`, control global de mute y paginación infinita).
  - [ ] Carrusel de descubrimiento en inicio con recomendaciones basadas en `user_events`.
- **Migración SQL (`supabase/migrations/0004_reels_discovery_indexes.sql`):**
  - [ ] Índices parciales para productos activos con video (`video_url IS NOT NULL`).
  - [ ] RPC o consulta optimizada de feed recomendado por usuario autenticado.
- **Criterio de Verificación:**
  - [ ] Autoplay estable en iOS/Android/Desktop respetando políticas de mute, solo un video reproduciéndose a la vez y limpieza total de observers al salir de `/reels`.

---

## Etapa 5 — Chat Privado en Tiempo Real y Adjuntos ⏳

- **Frontend:**
  - [ ] `src/features/chat/`: vista `/chat` protegida, lista de conversaciones por producto, envío de mensajes en JSX puro (cero `innerHTML`), recibos de lectura `read_at` y subida de imágenes vía Signed URLs.
  - [ ] Suscripción Realtime siempre con `{ config: { private: true } }` y `supabase.removeChannel(channel)` en el cleanup de `useEffect`.
- **Migración SQL (`supabase/migrations/0005_private_chat_realtime.sql`):**
  - [ ] Tablas `public.conversations` y `public.messages` con RLS exclusiva para `buyer_id` / `seller_id` (`(SELECT auth.uid())`).
  - [ ] Políticas en `realtime.messages` para autorización de canales privados.
  - [ ] Bucket privado `chat-attachments` + políticas RLS y RPC `mark_conversation_read`.
- **Criterio de Verificación:**
  - [ ] Mensajes en vivo entre comprador y vendedor sin fugas de canal; un tercero autenticado no puede leer mensajes, suscribirse al canal ni acceder a adjuntos privados.

---

## Etapa 6 — Carrito, Checkout Atómico y Escrow (`BIGINT`) ⏳

- **Frontend:**
  - [ ] `src/features/orders/`: rutas `/carrito`, `/checkout` y `/pedidos` (vista unificada de compras y ventas).
  - [ ] Cero cálculos financieros definitivos en cliente; botón "Confirmar entrega" visible solo al comprador en órdenes `held`.
- **Migración SQL (`supabase/migrations/0006_orders_escrow_rpcs.sql`):**
  - [ ] Tablas `public.orders`, `public.order_items` y `public.escrow_ledger` con todos los importes en `BIGINT` (`*_minor`) y `CHECK (... >= 0)`.
  - [ ] Revocación total de `INSERT`/`UPDATE`/`DELETE` directos en `orders`/`order_items`/`escrow_ledger`.
  - [ ] RPCs `SECURITY DEFINER`: `create_order_from_cart`, `mark_order_held` (servidor/webhook), `confirm_order_delivery` (15% APEX / 85% vendedor) y `cancel_order`.
- **Criterio de Verificación:**
  - [ ] Creación de orden y liberación de fondos son atómicas en PostgreSQL; manipular precios, cantidades o estados desde DevTools es imposible.

---

## Etapa 7 — Panel Administrativo, Moderación y Auditoría ⏳

- **Frontend:**
  - [ ] `src/features/admin/`: ruta `/admin` protegida por rol `admin`, métricas operativas, moderación de productos, supervisión de órdenes/escrow y consulta de auditoría.
- **Migración SQL (`supabase/migrations/0007_admin_moderation_audit.sql`):**
  - [ ] Tabla inmutable `public.audit_logs`.
  - [ ] RPCs `SECURITY DEFINER` verificando `private.is_admin()` para métricas, moderación y asignación de roles.
- **Criterio de Verificación:**
  - [ ] Usuarios sin rol `admin` son bloqueados tanto en UI como en PostgreSQL; toda acción administrativa genera registro inmutable en `audit_logs`.

---

## Etapa 8 — Endurecimiento Final, QA y Producción Comercial ⏳

- **Frontend e Infraestructura:**
  - [ ] Code-splitting de rutas con `React.lazy` y optimización de bundles.
  - [ ] Verificación integral de CSP y cabeceras en Cloudflare Pages (`public/_headers`) y previews en Vercel (`vercel.json`).
  - [ ] Integración de webhooks firmados para pasarela de pagos real en Edge Functions.
- **Migración SQL (`supabase/migrations/0008_hardening_rls_audit.sql`):**
  - [ ] Auditoría completa de `FORCE ROW LEVEL SECURITY`, índices de rendimiento y Supabase Security/Performance Advisors.
- **Criterio de Verificación:**
  - [ ] 0 hallazgos críticos de seguridad en Advisors, `npx tsc --noEmit` + `npm run build` limpios y validación E2E en producción comercial en Cloudflare Pages.
