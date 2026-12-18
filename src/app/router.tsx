import { createBrowserRouter, Navigate } from 'react-router-dom';
import { Compass, Film, MessageCircle, PlusSquare } from 'lucide-react';
import { AppShell } from './AppShell';
import { AuthCallbackPage } from '../features/auth/AuthCallbackPage';
import { AuthPage } from '../features/auth/AuthPage';
import { ProtectedRoute } from '../features/auth/ProtectedRoute';
import { HomePage } from '../features/home/HomePage';
import { ModulePlaceholderPage } from '../features/home/ModulePlaceholderPage';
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
    path: '/',
    element: <AppShell />,
    children: [
      {
        index: true,
        element: <HomePage />,
      },
      {
        path: 'explorar',
        element: (
          <ModulePlaceholderPage
            title="Explorar catálogo"
            phaseLabel="Próximamente · Fase 2"
            description="Aquí se listarán los productos activos con búsqueda segura, filtros por categoría y precios formateados desde unidades enteras (amount_minor)."
            icon={Compass}
          />
        ),
      },
      {
        path: 'reels',
        element: (
          <ModulePlaceholderPage
            title="Reels de producto"
            phaseLabel="Próximamente · Fase 2"
            description="Feed vertical full-viewport con scroll-snap, reproducción inteligente mediante IntersectionObserver y acciones directas a producto y chat."
            icon={Film}
          />
        ),
      },
      {
        path: 'publicar',
        element: (
          <ProtectedRoute>
            <ModulePlaceholderPage
              title="Publicar producto"
              phaseLabel="Próximamente · Fase 2"
              description="Gestor multimedia con recortador de video integrado (15s–90s) y validación estricta de archivos antes de subir a Supabase Storage."
              icon={PlusSquare}
            />
          </ProtectedRoute>
        ),
      },
      {
        path: 'chat',
        element: (
          <ProtectedRoute>
            <ModulePlaceholderPage
              title="Chat privado"
              phaseLabel="Próximamente · Fase 3"
              description="Mensajería en tiempo real sobre canales privados de Supabase Realtime (private: true) con adjuntos en bucket privado y URLs firmadas."
              icon={MessageCircle}
            />
          </ProtectedRoute>
        ),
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
