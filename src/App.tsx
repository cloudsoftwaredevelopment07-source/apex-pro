import { useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router-dom';
import { router } from './app/router';
import { AuthProvider, useAuth } from './features/auth/AuthProvider';
import { ChatInboxProvider } from './features/chat/ChatInboxProvider';
import { CartProvider } from './features/checkout/CartContext';
import {
  initTelemetryLifecycle,
  setTelemetryAccessToken,
} from './lib/telemetry';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function TelemetryLifecycleBridge() {
  const { session } = useAuth();

  useEffect(() => {
    setTelemetryAccessToken(session?.access_token ?? null);
  }, [session?.access_token]);

  useEffect(() => {
    return initTelemetryLifecycle();
  }, []);

  return null;
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <TelemetryLifecycleBridge />
        <ChatInboxProvider>
          <CartProvider>
            <RouterProvider router={router} />
          </CartProvider>
        </ChatInboxProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
