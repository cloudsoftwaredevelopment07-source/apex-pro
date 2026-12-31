import { createBrowserRouter, Navigate } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { AppShell } from './AppShell';
import { AdminRoute } from '../features/auth/AdminRoute';
import { AuthCallbackPage } from '../features/auth/AuthCallbackPage';
import { AuthPage } from '../features/auth/AuthPage';
import { ProtectedRoute } from '../features/auth/ProtectedRoute';
import { ResetPasswordPage } from '../features/auth/ResetPasswordPage';
import { ExplorePage } from '../features/catalog/ExplorePage';
import { ProductDetailPage } from '../features/catalog/ProductDetailPage';
import { ChatsPage } from '../features/chat/ChatsPage';
import { CartPage } from '../features/checkout/CartPage';
import { CheckoutPage } from '../features/checkout/CheckoutPage';
import { DiagnosticsPage } from '../features/diagnostics/DiagnosticsPage';
import { HomePage } from '../features/home/HomePage';
import { UpcomingStagePage } from '../features/home/UpcomingStagePage';
import { PrivacyPage } from '../features/legal/PrivacyPage';
import { TermsPage } from '../features/legal/TermsPage';
import { OrdersPage } from '../features/orders/OrdersPage';
import { ProfilePage } from '../features/profile/ProfilePage';
import { PublicProfilePage } from '../features/profile/PublicProfilePage';
import { EditProductPage } from '../features/publish/EditProductPage';
import { PublishPage } from '../features/publish/PublishPage';
import { ReelsPage } from '../features/reels/ReelsPage';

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
        path: 'u/:username',
        element: <PublicProfilePage />,
      },
      {
        path: 'explorar',
        element: <ExplorePage />,
      },
      {
        path: 'p/:slug',
        element: <ProductDetailPage />,
      },
      {
        path: 'publicar',
        element: (
          <ProtectedRoute>
            <PublishPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'editar/:id',
        element: (
          <ProtectedRoute>
            <EditProductPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'reels',
        element: <ReelsPage />,
      },
      {
        path: 'chats',
        element: (
          <ProtectedRoute>
            <ChatsPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'chats/:chatId',
        element: (
          <ProtectedRoute>
            <ChatsPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'chat',
        element: <Navigate to="/chats" replace />,
      },
      {
        path: 'carrito',
        element: <CartPage />,
      },
      {
        path: 'checkout',
        element: (
          <ProtectedRoute>
            <CheckoutPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'pedidos',
        element: (
          <ProtectedRoute>
            <OrdersPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'admin',
        element: (
          <AdminRoute>
            <UpcomingStagePage
              title="Panel de administración y disputas"
              stageLabel="Etapa 7"
              description="Panel Administrativo Live, Sala de Disputas (SLA 48 h), Antifraude y Auditoría Inmutable."
              highlights={[
                'Acceso protegido tanto en UI (AdminRoute) como en servidor (private.is_admin()).',
                'Resolución de disputas y controles antifraude con auditoría inmutable.',
                'Migración planificada: 0007_admin_disputes_audit.sql.',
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
