import { createBrowserRouter, Navigate } from 'react-router-dom';
import {
  Compass,
  Film,
  MessageCircle,
  Package,
  PlusSquare,
  ShieldCheck,
} from 'lucide-react';
import { AppShell } from './AppShell';
import { AdminRoute } from '../features/auth/AdminRoute';
import { AuthCallbackPage } from '../features/auth/AuthCallbackPage';
import { AuthPage } from '../features/auth/AuthPage';
import { ProtectedRoute } from '../features/auth/ProtectedRoute';
import { ResetPasswordPage } from '../features/auth/ResetPasswordPage';
import { DiagnosticsPage } from '../features/diagnostics/DiagnosticsPage';
import { HomePage } from '../features/home/HomePage';
import { UpcomingStagePage } from '../features/home/UpcomingStagePage';
import { PrivacyPage } from '../features/legal/PrivacyPage';
import { TermsPage } from '../features/legal/TermsPage';
import { ProfilePage } from '../features/profile/ProfilePage';

export const router = createBrowserRouter([
  {
    path: '/auth',
    element: <AuthPage />,
  },
  {
    path: '/auth/callback',
    element: <AuthCallbackPage />,
  },
  {
    path: '/auth/reset',
    element: <ResetPasswordPage />,
  },
  {
    path: '/',
    element: <AppShell />,
    children: [
      {
        index: true,
        element: <HomePage />,
      },
      {
        path: 'diagnostico',
        element: <DiagnosticsPage />,
      },
      {
        path: 'perfil',
        element: (
          <ProtectedRoute>
            <ProfilePage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'explorar',
        element: (
          <UpcomingStagePage
            title="Explorar catálogo"
            stageLabel="Etapa 2"
            description="Catálogo completo de productos activos con búsqueda segura, filtros por categoría y precios formateados desde enteros en PostgreSQL."
            highlights={[
              'Búsqueda con debounce y filtros por categoría sin inyección de comodines.',
              'Ficha detallada con galería multimedia y registro de vistas vía RPC.',
              'Migración planificada: 0002_catalog_products.sql.',
            ]}
            icon={Compass}
          />
        ),
      },
      {
        path: 'publicar',
        element: (
          <UpcomingStagePage
            title="Publicar producto"
            stageLabel="Etapa 3"
            description="Herramienta de publicación para vendedores con soporte multimedia y recortador de video integrado antes de subir a Supabase Storage."
            highlights={[
              'Hasta 10 medios por publicación con validación estricta de formato y tamaño.',
              'Recortador de video nativo (15s–90s) con limpieza de recursos en React.',
              'Migración planificada: 0003_storage_product_media.sql.',
            ]}
            icon={PlusSquare}
          />
        ),
      },
      {
        path: 'reels',
        element: (
          <UpcomingStagePage
            title="Reels de producto"
            stageLabel="Etapa 4"
            description="Experiencia vertical en pantalla completa para descubrir artículos en video con reproducción automática optimizada."
            highlights={[
              'Scroll-snap vertical con IntersectionObserver y control global de audio.',
              'Accesos directos al producto y al chat con el vendedor.',
              'Migración planificada: 0004_reels_discovery_indexes.sql.',
            ]}
            icon={Film}
          />
        ),
      },
      {
        path: 'chats',
        element: (
          <UpcomingStagePage
            title="Chat privado"
            stageLabel="Etapa 5"
            description="Mensajería en tiempo real entre compradores y vendedores sobre canales privados de Supabase Realtime."
            highlights={[
              'Canales siempre privados (private: true) con cleanup en useEffect.',
              'Adjuntos en bucket privado mediante URLs firmadas.',
              'Migración planificada: 0005_private_chat_realtime.sql.',
            ]}
            icon={MessageCircle}
          />
        ),
      },
      {
        path: 'chat',
        element: <Navigate to="/chats" replace />,
      },
      {
        path: 'pedidos',
        element: (
          <UpcomingStagePage
            title="Pedidos y Pago Protegido"
            stageLabel="Etapa 6"
            description="Gestión unificada de compras y ventas con checkout atómico en servidor y montos enteros (BIGINT amount_minor)."
            highlights={[
              'Comisión 15% APEX / 85% vendedor calculada exclusivamente vía RPCs SECURITY DEFINER.',
              'Confirmación de entrega protegida con máquina de estados en PostgreSQL.',
              'Migración planificada: 0006_orders_escrow_rpcs.sql.',
            ]}
            icon={Package}
          />
        ),
      },
      {
        path: 'admin',
        element: (
          <AdminRoute>
            <UpcomingStagePage
              title="Panel de administración"
              stageLabel="Etapa 7"
              description="Centro operativo para moderación de catálogo, supervisión de órdenes y consulta de registros de auditoría inmutables."
              highlights={[
                'Acceso protegido tanto en UI (AdminRoute) como en servidor (private.is_admin()).',
                'Registro inmutable de acciones en audit_logs.',
                'Migración planificada: 0007_admin_moderation_audit.sql.',
              ]}
              icon={ShieldCheck}
            />
          </AdminRoute>
        ),
      },
      {
        path: 'terminos',
        element: <TermsPage />,
      },
      {
        path: 'privacidad',
        element: <PrivacyPage />,
      },
    ],
  },
  {
    path: '*',
    element: <Navigate to="/" replace />,
  },
]);
