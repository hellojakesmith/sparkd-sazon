import { useEffect } from 'react';
import { RouterProvider } from 'react-router-dom';
import { App as CapApp } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppProvider } from './context/AppContext';
import { iapService } from './services/iapService';
import { router } from './routes';

// ─── Deep-link handler ────────────────────────────────────────────────────────
// Listens for getsparkd:// URLs coming back from Stripe Checkout (or any other
// in-app browser) and handles the result inside the app.
function DeepLinkHandler() {
  const { refreshUser } = useAuth();

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    const listener = CapApp.addListener('appUrlOpen', async ({ url }) => {
      try {
        // Close the in-app browser if it's still open
        await Browser.close().catch(() => {});

        const parsed = new URL(url);

        if (parsed.host === 'workout-purchase-success') {
          // Webhook has (or will) unlock the product server-side.
          // Refresh the user object so purchased_workout_products is up-to-date.
          await refreshUser();
          // Navigate to the AI Coach area
          router.navigate('/ai');
        }

        if (parsed.host === 'workout-purchase-cancel') {
          router.navigate('/ai');
        }
      } catch {
        // Malformed URL — ignore
      }
    });

    return () => {
      listener.then((l) => l.remove());
    };
  }, [refreshUser]);

  return null;
}

// Initialize StoreKit 2 transaction listeners on native iOS at app startup.
// Required so pending transactions (e.g. from a purchase that completed while
// the app was closed) are delivered to the app.
function IAPInitializer() {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    if (Capacitor.getPlatform() !== 'ios') return;

    iapService.initialize().catch((err) => {
      console.error('[App] iapService.initialize failed:', err);
    });
  }, []);

  return null;
}

function PullToRefreshHandler() {
  useEffect(() => {
    let startY = 0;
    let startX = 0;
    let pullDistance = 0;
    let trackingPull = false;
    const refreshThreshold = 90;

    const handleTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) return;

      trackingPull = window.scrollY <= 0;
      if (!trackingPull) return;

      const touch = event.touches[0];
      startY = touch.clientY;
      startX = touch.clientX;
      pullDistance = 0;
    };

    const handleTouchMove = (event: TouchEvent) => {
      if (!trackingPull || event.touches.length !== 1) return;

      const touch = event.touches[0];
      const deltaY = touch.clientY - startY;
      const deltaX = touch.clientX - startX;

      if (Math.abs(deltaX) > Math.abs(deltaY)) {
        trackingPull = false;
        return;
      }

      if (deltaY > 0) {
        pullDistance = deltaY;
      }
    };

    const handleTouchEnd = () => {
      if (trackingPull && pullDistance >= refreshThreshold && window.scrollY <= 0) {
        window.location.reload();
      }

      trackingPull = false;
      pullDistance = 0;
    };

    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });

    return () => {
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
    };
  }, []);

  return null;
}

export default function App() {
  return (
    <AuthProvider>
      <AppProvider>
        <DeepLinkHandler />
        <IAPInitializer />
        <PullToRefreshHandler />
        <RouterProvider router={router} />
      </AppProvider>
    </AuthProvider>
  );
}
