# APEX Pro — Roadmap Tracker (Etapas 0 a 8)

Documento de control oficial para construir **APEX Pro** de forma incremental, verificable y segura. Cada etapa se cierra únicamente cuando cumple su **Frontend**, **Migración SQL** y **Criterio de Verificación**.

---

## Resumen de Estado

| Etapa | Nombre | Estado | Migración SQL |
| :---: | :--- | :---: | :--- |
| **0** | Fundación Limpia y Diagnóstico | ✅ Completada | N/A (conectividad base) |
| **1** | Identidad, Auth OAuth, RBAC y Perfil | ✅ Completada | `0001_auth_roles_profiles.sql` |
| **2** | Catálogo Base, Publicación Foto-Primero y Pipeline Multimedia $0 | ✅ Completada | `0002_catalog_media.sql` |
| **3** | RLS Anon, Búsqueda ES, Ficha, Likes, Guest Gate y Reels 60 FPS | ✅ Completada | `0003_search_likes_discovery.sql` |
| **4** | Reels Verticales y Carrusel de Descubrimiento | ⏳ Pendiente | `0004_reels_discovery_indexes.sql` |
| **5** | Chat Privado en Tiempo Real y Adjuntos | ⏳ Pendiente | `0005_private_chat_realtime.sql` |
| **6** | Carrito, Checkout Atómico y Pago Protegido (`BIGINT`) | ⏳ Pendiente | `0006_orders_escrow_rpcs.sql` |
| **7** | Panel Administrativo, Moderación y Auditoría | ⏳ Pendiente | `0007_admin_moderation_audit.sql` |
| **8** | Endurecimiento Final, QA y Producción Comercial | ⏳ Pendiente | `0008_hardening_rls_audit.sql` |

---

## Etapa 0 — Fundación Limpia y Diagnóstico ✅

- **Frontend:**
  - [x] Proyecto limpio con React 19 + Vite + TypeScript (`strict: true`) + Tailwind CSS v4 (`@tailwindcss/vite`), React Router DOM, TanStack React Query, `@supabase/supabase-js`, Lucide React, Zod y DOMPurify.
  - [x] Sistema de diseño base dark-mode en `src/index.css` con verde APEX (`#00A86B`), tipografía limpia y variables CSS.
  - [x] Cliente singleton `src/lib/supabase.ts` leyendo `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` sin exponer secretos.
  - [x] Pantalla inicial `src/App.tsx` ("APEX Pro — Etapa 0 Activa") con panel de diagnóstico en vivo (variables de entorno + latencia/conectividad de red con Supabase) y resumen visual de Etapas 0 a 8 (preservado en Etapa 1 bajo `/diagnostico`).
- **Configuración y Despliegue Dual:**
  - [x] `AGENTS.md`, `docs/ROADMAP_TRACKER.md`, `.gitignore` y `.env.example`.
  - [x] `vercel.json` (SPA rewrite `/(.*) -> /index.html`) y `public/_headers` (CSP estricta para Cloudflare Pages).
- **Migración SQL:**
  - [x] No requerida en Etapa 0 (proyecto Supabase limpio validado mediante health check HTTP).
- **Criterio de Verificación:**
  - [x] `npx tsc --noEmit` y `npm run build` finalizan con 0 errores.
  - [x] Despliegue automático en Vercel desde `main` mostrando el estado en vivo de configuración y conectividad con Supabase sin revelar llaves.

---

## Etapa 1 — Identidad, Auth OAuth, RBAC y Perfil ✅

- **Frontend y Utilidades:**
  - [x] `src/lib/database.types.ts` (tipos estrictos para `profiles` y `user_roles`), `src/lib/sanitize.ts` (wrapper de DOMPurify y helpers seguros) y `src/lib/supabase.ts` tipado con `Database` y `auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true }`.
  - [x] `src/features/auth/`: `AuthProvider.tsx` (`session`, `user`, `profile`, `role`, `isLoading`, `signOut`, cleanup de `onAuthStateChange`), `ProtectedRoute.tsx`, `AdminRoute.tsx` (UX), `AuthPage.tsx` (`/auth` con botón Google protegido contra doble clic, pestañas login/registro Zod y recuperación de contraseña), `AuthCallbackPage.tsx` (`/auth/callback` seguro ante React 19 StrictMode con `useRef`) y `ResetPasswordPage.tsx` (`/auth/reset`).
  - [x] `src/app/AppShell.tsx` (sidebar en escritorio `>=1024px`, cabecera compacta y barra inferior móvil fija con `safe-area-inset-bottom`) y `src/app/router.tsx` con rutas `/`, `/diagnostico`, `/auth`, `/auth/callback`, `/auth/reset`, `/perfil`, `/explorar`, `/reels`, `/publicar`, `/chats`, `/pedidos`, `/admin`, `/terminos` y `/privacidad`.
  - [x] `src/features/profile/`: `ProfilePage.tsx`, `queries.ts` y `schemas.ts` (avatar con fallback de iniciales, `full_name`, `@username`, rol desde `user_roles`, insignias `verified_flags`, cierre de sesión y edición Zod únicamente de `username`, `full_name`, `bio`, `city` con manejo de `23505`).
  - [x] `src/features/diagnostics/DiagnosticsPage.tsx` (`/diagnostico`), `src/features/home/HomePage.tsx` (`/`) y `src/features/home/UpcomingStagePage.tsx`.
  - [x] `src/features/legal/TermsPage.tsx` (`/terminos`) y `src/features/legal/PrivacyPage.tsx` (`/privacidad`) con terminología "Pago Protegido" para verificación de Google Cloud OAuth.
- **Migración SQL (`supabase/migrations/0001_auth_roles_profiles.sql`):**
  - [x] Esquema `private` con `private.is_admin()`, `private.set_updated_at()` y `private.handle_new_user()`.
  - [x] Tabla `public.user_roles` (`ENABLE` + `FORCE ROW LEVEL SECURITY`, `REVOKE ALL`, solo `SELECT` de rol propio/admin con `(SELECT auth.uid())`).
  - [x] Tabla `public.profiles` sin columna `role` ni `email` público, con `verified_flags` JSONB y Column-Level Security (`GRANT UPDATE (username, full_name, avatar_url, bio, city)`).
  - [x] Trigger `on_auth_user_created` en `auth.users`.
- **Criterio de Verificación:**
  - [x] `npx tsc --noEmit`, `npm run typecheck`, `npm run build` y escaneo de seguridad (`innerHTML`, `dangerouslySetInnerHTML`, `service_role`) finalizan con 0 errores/hallazgos.
  - [x] Despliegue en `main` con rutas OAuth, perfil protegido y páginas legales públicas; verificación final en Supabase al aplicar `0001_auth_roles_profiles.sql` y configurar redirect URLs (`/auth/callback` y `/auth/reset`).

---

## Etapa 2 — Catálogo Base, Publicación Foto-Primero y Pipeline Multimedia $0 ✅

- **Migración SQL (`supabase/migrations/0002_catalog_media.sql`):**
  - [x] Copia literal 1:1 del esquema aplicado en Supabase (`categories`, `products`, `product_media`, `private.enforce_product_media_limits()`, bucket `dev-public-media` y políticas RLS/CLS).
  - [x] `src/lib/database.types.ts` actualizado con `categories`, `products` y `product_media` en paridad estricta 1:1.
- **Utilidades Financieras y Gateway Multimedia $0:**
  - [x] `src/lib/money.ts`: helpers enteros en centavos (`formatMinorCurrency`, `parseDollarsToMinor`) y calculadora informativa del modelo híbrido (vendedor 6% máx. $25 / comprador 5% + $0.50 máx. $25).
  - [x] `workers/r2-media-gateway/` (`package.json`, `wrangler.toml`, `tsconfig.json`, `src/index.ts`): Worker Cloudflare R2 validando JWT de Supabase, límites (imágenes ≤2 MB, videos ≤6 MB) y magic bytes reales (WebP/JPEG/PNG/MP4/WebM).
  - [x] `src/features/publish/services/media.service.ts`: adaptador dual (`cloudflare_r2` si `VITE_R2_UPLOAD_ENDPOINT` está configurado, fallback `supabase_dev` en `dev-public-media` bajo `{userId}/{productId}/{filename}`).
  - [x] `.env.example`, `src/vite-env.d.ts` y CSP en `public/_headers` actualizados (`worker-src 'self' blob:`, orígenes `*.r2.dev` / `*.workers.dev`).
- **Pipeline Multimedia Cliente y Experiencia Foto-Primero:**
  - [x] `src/features/publish/workers/imageCompressor.worker.ts` y `services/imagePipeline.ts`: Web Worker (`createImageBitmap` + `OffscreenCanvas`) generando `full` (1200 px, WebP 0.80) y `thumb` (400 px, WebP 0.78) sin EXIF/GPS, con verificación `blob.type === 'image/webp'` y fallback JPEG / hilo principal.
  - [x] `src/features/publish/components/VideoTrimmerModal.tsx`: timeline arrastrable estilo WhatsApp (5s–30s), prioridad H.264/MP4 antes que WebM, `850 kbps`, extracción automática de `poster.webp` y cleanup estricto de `URL.createObjectURL` / `MediaStream`.
  - [x] `src/features/publish/components/PhotoFirstZone.tsx`: hasta 6 fotos + 1 video, peso comprimido KB/MB, badge `Portada` y reordenamiento táctil con `SortableJS` (`delay: 120`, `delayOnTouchOnly: true`, `touchStartThreshold: 5`).
  - [x] `src/features/publish/schemas.ts`, `queries.ts`, `PublishPage.tsx` (`/publicar`), `EditProductPage.tsx` (`/editar/:id`), `src/features/profile/MyProductsSection.tsx` (tabs Activos/Borradores/Archivados, Editar, Archivar/Reactivar y Eliminar con limpieza en storage) y grid responsivo en `src/features/home/HomePage.tsx` (2 cols móvil, 4 escritorio, filtro rápido por categoría).
- **Criterio de Verificación:**
  - [x] `npx tsc --noEmit`, `npm run typecheck`, `npm run build` y escaneo de seguridad (`innerHTML`, `dangerouslySetInnerHTML`, `service_role`) finalizan con 0 errores/hallazgos.

---

## Etapa 3 — RLS Anon, Búsqueda ES, Ficha, Likes, Guest Gate y Reels 60 FPS ✅

- **Migración SQL (`supabase/migrations/0003_search_likes_discovery.sql`):**
  - [x] Separación RLS por rol (`anon` vs `authenticated`) en `public.products` y `public.product_media` sin invocar `private` en políticas `anon`.
  - [x] Extensiones `unaccent` + `pg_trgm`, configuración `public.es_sin_tildes`, columnas `title_normalized` / `search_vector`, trigger `private.products_sync_search()` e índices GIN.
  - [x] Tabla `public.product_likes` + trigger atómico `private.sync_product_likes_count()` y RLS.
  - [x] RPCs `SECURITY INVOKER`: `public.search_products(...)` y `public.get_reels_feed(...)`.
  - [x] `src/lib/database.types.ts` actualizado en paridad estricta 1:1 y regla de separación RLS añadida a `AGENTS.md`.
- **Experiencia Observador y Guest Gate:**
  - [x] `src/shared/components/GuestGateModal.tsx` (`GuestGateModal` + `useGuestGate()`) con mensajes cercanos por acción y retorno seguro tras autenticación.
  - [x] `src/features/auth/returnTo.ts`, `AuthPage.tsx` y `AuthCallbackPage.tsx` preservando `returnTo` seguro en `sessionStorage` para Google OAuth y correo.
- **Búsqueda Inteligente, Ficha de Producto y Likes:**
  - [x] `src/features/catalog/queries.ts`: `useSearchProductsInfiniteQuery` (cursor compuesto `(created_at, id)` en `recent` sin query y `offset` en búsqueda/orden precio), `useProductBySlugQuery`, `useProductLikesQuery` y `useToggleLikeMutation` optimista.
  - [x] `src/features/catalog/ProductCard.tsx`, `ExplorePage.tsx` (`/explorar` con debounce 300 ms, URL compartible con `useSearchParams`, filtros combinables y skeletons) y `HomePage.tsx` (barra rápida hacia `/explorar?q=...`, acceso a `/reels` y `ProductCard`).
  - [x] `src/features/catalog/ProductDetailPage.tsx` (`/p/:slug` con galería foto/video, desglose informativo Pago Protegido, tarjeta vendedor con `verified_flags`, compartir y avisos limpios de Etapa 4/5).
- **Motor `/reels` a 60 FPS:**
  - [x] `src/features/reels/queries.ts` y `ReelsPage.tsx` (`h-[100dvh]`, `scroll-snap-type: y mandatory`, `content-visibility: auto`, un único `IntersectionObserver` con `threshold: 0.65`, ventana RAM `[activeIndex - 1, activeIndex + 1]`, precarga con 3 slides restantes, filtro `Todos`/`Solo videos` y riel lateral alcanzable con el pulgar).
  - [x] `AppShell.tsx` con layout full-bleed `100dvh` en `/reels` y rutas registradas en `router.tsx`.
- **Criterio de Verificación:**
  - [x] `npx tsc --noEmit`, `npm run typecheck`, `npm run build` y escaneo de seguridad (`innerHTML`, `dangerouslySetInnerHTML`, `service_role`) finalizan con 0 errores/hallazgos.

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
