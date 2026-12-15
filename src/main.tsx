import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createRouter } from '@tanstack/react-router';
import { msalInstance } from '@/lib/msal';
import { exchangeEntraToken } from '@/api/auth';
import { captureDeeplink } from '@/lib/deeplink';
import { routeTree } from './routeTree.gen';
import './index.css';

window.addEventListener('vite:preloadError', () => {
  const last = Number(sessionStorage.getItem('chunkReloadAt') ?? 0);
  if (Date.now() - last < 10000) return;
  sessionStorage.setItem('chunkReloadAt', String(Date.now()));
  window.location.reload();
});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

const router = createRouter({
  routeTree,
  defaultPreload: 'intent',
  context: { queryClient },
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}

const rootEl = document.getElementById('root')!;

function render() {
  createRoot(rootEl).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </StrictMode>,
  );
}

/**
 * Boot sequence: initialise MSAL and handle any pending redirect from
 * Microsoft. If we just came back from Entra sign-in, exchange the ID
 * token for a panwar_session cookie, then replaceState to /dashboard so
 * the router lands in the right place.
 */
async function boot() {
  captureDeeplink();

  await msalInstance.initialize();

  const result = await msalInstance.handleRedirectPromise();
  if (result?.idToken) {
    try {
      await exchangeEntraToken(result.idToken);
      queryClient.invalidateQueries({ queryKey: ['me'] });
      window.history.replaceState({}, '', '/dashboard');
    } catch (err) {
      console.error('Entra token exchange failed:', err);
    }
  }

  render();
}

boot();
