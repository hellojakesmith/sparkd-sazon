import { useEffect } from 'react';
import { RouterProvider } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { AppProvider } from './context/AppContext';
import { router } from './routes';
import { AppToaster } from './Layout';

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
        <PullToRefreshHandler />
        <RouterProvider router={router} />
        {/* One toaster for EVERY route — auth and payment screens live
            outside Layout, and their toast errors were invisible. */}
        <AppToaster />
      </AppProvider>
    </AuthProvider>
  );
}
