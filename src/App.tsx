import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router-dom';
import { router } from './app/router';
import { AuthProvider } from './features/auth/AuthProvider';
import { ChatInboxProvider } from './features/chat/ChatInboxProvider';
import { CartProvider } from './features/checkout/CartContext';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ChatInboxProvider>
          <CartProvider>
            <RouterProvider router={router} />
          </CartProvider>
        </ChatInboxProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
