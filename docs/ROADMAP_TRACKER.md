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
| **4** | Carrito Multi-Vendedor, Pago Protegido, Libro Mayor y QR/PIN | ✅ Completada | `0004_orders_ledger_qr.sql` + `0004b_qr_pin_rate_limit.sql` |
| **5** | Chat Privado estilo WhatsApp, Realtime y Ofertas | ✅ Completada | `0005_chat_private_realtime.sql` |
| **6** | Telemetría por Lotes, Recomendaciones Híbridas (`pg_cron`) y Reseñas Verificadas | ✅ Completada | `0006_recs_telemetry_reviews.sql` |
| **7** | Panel Administrativo Live, Sala de Disputas (SLA 48 h), Antifraude y Auditoría Inmutable | ✅ Completada | `0007_admin_disputes_audit.sql` |
| **8** | Webhooks Bancarios HMAC, Code-Splitting, Auditoría RLS, Edge SEO, PWA + Web Push, Backups R2 y Producción Cloudflare Pages | ⏳ Pendiente | `0008_hardening_pwa_production.sql` |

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

## Etapa 4 — Hotfixes Etapa 3, Carrito Multi-Vendedor, Pago Protegido, Libro Mayor y QR/PIN ✅

- **Hotfixes de Etapa 3 y Reglas en `AGENTS.md`:**
  - [x] Desambiguación PostgREST (`PGRST201`) en `src/features/publish/queries.ts` y `src/features/catalog/queries.ts` usando `profiles!products_seller_id_fkey`.
  - [x] Validación en tiempo real de precio (`> $0.00`) y stock (`>= 1` entero) en `schemas.ts`, `ProductDetailsFormFields.tsx`, `PublishPage.tsx` y `EditProductPage.tsx` con bloqueo de caracteres inválidos y botones deshabilitados ante error.
  - [x] Reglas permanentes agregadas en `AGENTS.md`: desambiguación `!constraint_name` en PostgREST y expresiones SQL (`COALESCE`, `GREATEST`, `LEAST`, `NULLIF`) sin prefijo `pg_catalog.`.
  - [x] `Permissions-Policy: camera=(self)` en `public/_headers` y `vercel.json` para escaneo QR opcional (`BarcodeDetector`).
- **Migración SQL (`supabase/migrations/0004_orders_ledger_qr.sql`):**
  - [x] Copia literal 1:1 del SQL aplicado en Supabase: hotfix `private.products_sync_search()` sin `pg_catalog.` en `COALESCE`, extensión `pgcrypto`, tablas `checkout_groups`, `orders`, `order_items`, `order_pickup_secrets`, `ledger_accounts`, `journal_entries`, `postings` con triggers de inmutabilidad y balance cero diferido al COMMIT.
  - [x] Bucket privado `order-proofs` y las 8 RPCs públicas (`create_checkout_atomic`, `confirm_sandbox_payment_atomic`, `cancel_pending_order_atomic`, `verify_pickup_pin_atomic`, `mark_order_shipped_atomic`, `mark_shipping_delivered_atomic`, `confirm_delivery_and_release_atomic`, `get_order_ledger_audit`) más `private.process_due_auto_releases()` y `pg_cron`.
  - [x] `src/lib/database.types.ts` actualizado en paridad 1:1 estricta usando `type` aliases y `Relationships`.
- **Frontend (`src/features/checkout/` y `src/features/orders/`):**
  - [x] `CartContext.tsx` (intención visual en `localStorage`, validada con Zod), badge en `AppShell.tsx`, botones reales en `ProductDetailPage.tsx` y `ReelsPage.tsx`, y `/carrito` (`CartPage.tsx`) agrupando por vendedor/modalidad.
  - [x] `/checkout` (`CheckoutPage.tsx`, protegida) llamando `create_checkout_atomic` y paso **Modo Sandbox Beta** (`confirm_sandbox_payment_atomic`).
  - [x] `/pedidos` (`OrdersPage.tsx`, protegida) con tarjeta **Balance en Libro Mayor** (`-SUM(postings.amount_minor)` en `seller_payable`), pestañas Mis compras / Mis ventas, QR local (`qrcode`) de alto contraste (`errorCorrectionLevel: 'M'`, `margin: 4`, `bg-white p-4 rounded-2xl`) + PIN formateado `123 456` (`PickupQrPanel.tsx`), verificador con bloqueo persistente de 15 min (`PickupPinVerifier.tsx`), escáner QR universal con `BarcodeDetector` + fallback diferido `jsqr` compatible con iOS Safari (`QrScannerModal.tsx`), despacho con foto comprimida en `order-proofs` (`ShippingDispatchForm.tsx`), seguimiento con URL firmada y cuenta regresiva 48 h (`ShippingTrackingCard.tsx`), y modal de auditoría contable (`LedgerAuditModal.tsx`).
- **Migración SQL Complementaria (`supabase/migrations/0004b_qr_pin_rate_limit.sql`):**
  - [x] Columnas `pickup_pin_attempts` y `pickup_pin_locked_until` en `public.orders` y RPC `public.verify_pickup_pin_atomic` retornando JSONB `{ ok, code, error, remaining_attempts, locked_until }` sin hacer rollback del contador (límite de 5 intentos / bloqueo de 15 minutos).
  - [x] Manejo estricto de HTTP 200 `{ ok: false }` en `useVerifyPickupPinMutation` con refresco de contadores persistidos en caché y bloqueo persistente en UI tras recarga.
- **Criterio de Verificación:**
  - [x] `npx tsc --noEmit`, `npm run typecheck`, `npm run build` y escaneo de seguridad (`innerHTML`, `dangerouslySetInnerHTML`, `service_role`, `escrow` en UI) finalizan con 0 errores/hallazgos.

---

## Etapa 5 — Chat Privado estilo WhatsApp, Realtime y Ofertas ✅

- **Migración SQL (`supabase/migrations/0005_chat_private_realtime.sql`):**
  - [x] Copia literal 1:1 del SQL aplicado en Supabase: `chats`, `chat_participants`, `messages`, `chat_offers`, funciones `private.is_chat_member()` / `private.emit_realtime_broadcast()`, RLS en tablas y `realtime.messages`, bucket privado `chat-media` y las 6 RPCs (`get_or_create_chat_atomic`, `send_chat_message_atomic`, `advance_chat_cursor_atomic`, `create_chat_offer_atomic`, `respond_chat_offer_atomic`, `create_offer_checkout_atomic`).
  - [x] `src/lib/database.types.ts` actualizado en paridad 1:1 estricta con `type` aliases y `Relationships`.
- **Layout Móvil, Teclado Virtual (`--kb-inset`) y Servicios:**
  - [x] `index.html` actualizado con `interactive-widget=resizes-content`, `useVisualViewportKeyboard.ts` (`visualViewport` resize + scroll en `rAF`) y `chat.css` con grid de 3 breakpoints (`<768px`, `768–1023px`, `>=1024px`), `column-reverse`, píldoras de fecha sticky y `field-sizing: content` (+ fallback JS).
  - [x] Cola offline IndexedDB (`offlineOutbox.ts`), compresión/URLs firmadas con caché 50 min (`chatMedia.ts`) y escudo anti-phishing local (`safetyShield.ts`).
- **Realtime Privado, Interfaz WhatsApp y Ofertas:**
  - [x] `ChatInboxProvider.tsx` (canal global único `user_inbox:${user.id}` con `setAuth()` y `private: true`) + badge real de no leídos en `AppShell.tsx` + ocultamiento de barra inferior móvil en `/chats/:chatId`.
  - [x] `useChatRealtime.ts` (`chat:${chatId}` privado con `new_message`, `offer_updated`, `cursor_updated`, `typing` throttled 3s y `presence` en vivo), `ChatsPage.tsx`, `ChatInboxList.tsx`, `ChatThreadView.tsx`, `ChatComposer.tsx`, `ChatImageBubble.tsx`, `MakeOfferModal.tsx` y `OfferBubble.tsx` (Aceptar/Contraofertar/Rechazar + Pago Protegido negociado).
  - [x] Botones reales de chat conectados desde `ProductDetailPage.tsx`, `ReelsPage.tsx` y `OrdersPage.tsx` ("Chat de la orden").
  - [x] Pulido multipantalla y ergonomía final: sidebar plegable (`244px` ↔ `72px`, persistido en `apex_sidebar_collapsed`), rail compacto de `68px` en Tablet (`md`) para `/chats`, bottom-nav flex en lista móvil y pantalla completa `fixed inset-0 h-[100dvh]` en hilo móvil, chips de filtro (`Todos`, `No leídos`, `Con orden`), patrón SVG sutil, píldoras de fecha centradas, aviso de seguridad desplazable, burbujas `#005C4B` / `#1A232B` con colas en primera ráfaga, imágenes acotadas con overlay de hora/checks y compositor cápsula.
- **Criterio de Verificación:**
  - [x] `npx tsc --noEmit`, `npm run typecheck`, `npm run build` y escaneo de seguridad (`innerHTML`, `dangerouslySetInnerHTML`, `service_role`, `escrow` en UI) finalizan con 0 errores/hallazgos.

---

## Etapa 6 — Telemetría por Lotes, Recomendaciones Híbridas (`pg_cron`) y Reseñas Verificadas ✅

- **Migración SQL (`supabase/migrations/0006_recs_telemetry_reviews.sql`):**
  - [x] Copia literal 1:1 del SQL aplicado en Supabase: columnas `rating_avg` y `rating_count` en `public.profiles` (`GRANT SELECT`), tablas `public.reviews`, `public.user_events`, `public.user_category_affinity`, `public.item_cooccurrence` con `ENABLE` + `FORCE ROW LEVEL SECURITY` y políticas separadas por rol.
  - [x] RPCs `public.create_order_review_atomic`, `public.ingest_user_events_batch`, `public.get_personalized_feed`, `public.get_similar_products` y job nocturno `pg_cron` `apex_nightly_recs_compaction` (`private.compact_telemetry_and_affinities()`).
  - [x] `src/lib/database.types.ts` actualizado en paridad 1:1 estricta con todas las tablas, columnas y RPCs de la Etapa 6.
- **Telemetría por Lotes (`src/lib/telemetry.ts`):**
  - [x] Cola en memoria con envío cada 12 s o 12 eventos (`ingest_user_events_batch`), `session_id` y `apex_guest_cat_weights` en `sessionStorage`, y vaciado síncrono con `fetch(..., { keepalive: true })` únicamente en `visibilitychange` (`hidden`) y `pagehide` (preservando `bfcache`).
  - [x] Eventos conectados en `ProductDetailPage.tsx` (`detail_view`, `chat_start`), `ReelsPage.tsx` (`impression`, `dwell` ≥ 3 s, `quick_skip` < 1 s, `chat_start`), `catalog/queries.ts` (`like`), `MakeOfferModal.tsx` (`offer`), `OfferBubble.tsx` y `CheckoutPage.tsx` (`purchase`).
- **Recomendaciones Híbridas y Reseñas Verificadas:**
  - [x] `src/features/recommendations/queries.ts`, pestañas **`Para ti`** (default) y **`Más recientes`** en `HomePage.tsx`, badges de motivo (`Para ti`, `Similar`, `Nuevo`) y calificación del vendedor en `ProductCard.tsx`, y sección **"También te puede interesar"** en `ProductDetailPage.tsx`.
  - [x] `src/features/reviews/` (`queries.ts` con desambiguación `reviewer:profiles!reviews_reviewer_id_fkey` / `reviewee:profiles!reviews_reviewee_id_fkey`, `ReviewOrderModal.tsx`, `ReviewsList.tsx`), integración en `OrdersPage.tsx` para órdenes `released`, resumen en `/perfil` y ruta pública `/u/:username` (`PublicProfilePage.tsx`).
- **Criterio de Verificación:**
  - [x] `npx tsc --noEmit`, `npm run typecheck`, `npm run build` y escaneos de seguridad (`innerHTML`, `dangerouslySetInnerHTML`, `service_role`, `escrow` en UI, embeds ambiguos `profiles(` y `pg_catalog.coalesce|greatest|least|nullif` en `0006`) finalizan con 0 errores/hallazgos.

---

## Etapa 7 — Panel Administrativo Live, Sala de Disputas (SLA 48 h), Antifraude y Auditoría Inmutable ✅

- **Migración SQL (`supabase/migrations/0007_admin_disputes_audit.sql`):**
  - [x] Copia literal 1:1 del SQL aplicado en Supabase: columna `is_suspended` en `public.profiles`, sincronización automática de insignia `email` (`private.sync_user_email_verified()`), actualización de `private.release_order_funds()` para órdenes `disputed`, tablas `public.disputes`, `public.dispute_evidence`, `public.admin_audit_logs` (append-only inmutable), `public.platform_live_stats`, política `realtime_admin_live_select` y bucket privado `dispute-evidence`.
  - [x] Las 6 RPCs `SECURITY DEFINER`: `open_order_dispute_atomic`, `add_dispute_evidence_atomic`, `admin_resolve_dispute_atomic`, `admin_moderate_product_atomic`, `admin_update_user_governance_atomic` y `admin_get_dashboard_snapshot`.
  - [x] `src/lib/database.types.ts` y `PROFILE_SELECT_COLUMNS` actualizados en paridad 1:1 estricta.
- **Disputas para Comprador y Vendedor (`src/features/disputes/` y `OrdersPage.tsx`):**
  - [x] `sla.ts`, `queries.ts` (desambiguación PostgREST `!disputes_*_fkey` / `!dispute_evidence_submitted_by_fkey`, compresión WebP sin EXIF hacia `dispute-evidence/{orderId}/{userId}/{uuid}.{ext}` y Signed URLs), `OpenDisputeModal.tsx`, `DisputeDetailDrawer.tsx` y `DisputeEvidenceThumb.tsx` con lightbox.
  - [x] Integrado en `OrdersPage.tsx` con botón **`Reportar problema`**, badge con reloj SLA 48 h y **`Ver disputa y evidencias`**.
- **Panel Administrativo Live (`src/features/admin/`):**
  - [x] Ruta `/admin` protegida por `AdminRoute`, enlace **`Panel Admin`** en `AppShell.tsx` exclusivo para `role === 'admin'` con badge de disputas abiertas y suscripción privada Realtime `admin:live` (`useAdminLiveRealtime.ts` con `setAuth()` y `removeChannel` cleanup).
  - [x] 5 pestañas operativas: **Resumen y Antifraude** (`AdminOverviewTab.tsx`), **Sala de Disputas — War Room 3 Paneles** (`AdminDisputesWarRoom.tsx` con `LedgerAuditModal`), **Moderación de Catálogo** (`AdminModerationTab.tsx`), **Usuarios e Insignias** (`AdminUsersGovernanceTab.tsx`) y **Bitácora de Auditoría** (`AdminAuditLogsTab.tsx`).
- **Criterio de Verificación:**
  - [x] `npx tsc --noEmit`, `npm run typecheck`, `npm run build` y escaneos de seguridad (`innerHTML`, `dangerouslySetInnerHTML`, `service_role`, `escrow` en `src/`, embeds ambiguos `profiles(` y `pg_catalog.(coalesce|greatest|least|nullif)` en `0007`) finalizan con 0 errores/hallazgos.

---

## Etapa 8 — Webhooks Bancarios HMAC, Code-Splitting, Auditoría RLS, Edge SEO, PWA + Web Push, Backups R2 y Producción Cloudflare Pages ⏳

- **Frontend e Infraestructura:**
  - [ ] Webhooks bancarios HMAC en Edge Functions (`payment_webhook_events` idempotente).
  - [ ] Code-splitting de rutas con `React.lazy` y optimización de bundles.
  - [ ] Edge SEO para vistas compartidas (WhatsApp / Open Graph), PWA + Web Push y estrategia de backups R2.
  - [ ] Verificación integral de CSP y cabeceras en Cloudflare Pages (`public/_headers`) y previews en Vercel (`vercel.json`).
- **Migración SQL (`supabase/migrations/0008_hardening_pwa_production.sql`):**
  - [ ] Auditoría completa de `FORCE ROW LEVEL SECURITY`, índices de rendimiento, suscripciones push y Supabase Security/Performance Advisors.
- **Criterio de Verificación:**
  - [ ] 0 hallazgos críticos de seguridad en Advisors, `npx tsc --noEmit` + `npm run build` limpios y validación E2E en producción comercial en Cloudflare Pages.
