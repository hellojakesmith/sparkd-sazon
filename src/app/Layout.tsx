import { Navigate } from 'react-router-dom';
import { useApp } from './context/AppContext';
import { useAuth } from './context/AuthContext';
import { BottomNav } from './components/BottomNav';
import { AnimatedOutlet } from './components/AnimatedOutlet';
import { ErrorState, LoadingState } from './components/sazon';
import { Toaster } from './components/ui/sonner';

export function AppToaster() {
  return (
    <Toaster
      theme="light"
      position="top-center"
      offset="max(env(safe-area-inset-top), 16px)"
      toastOptions={{
        style: { background: '#fff', border: '1px solid var(--sazon-border)', color: 'var(--sazon-espresso)' },
      }}
    />
  );
}

export function Layout() {
  const { sazonSetup, sazonSetupLoading, sazonSetupError, refreshSazonSetup } = useApp();
  const { user } = useAuth();

  // A coach who hasn't set up client targets still belongs in the panel,
  // which is routed outside this layout.
  if (!sazonSetup) {
    return (
      <div className="min-h-screen bg-[var(--sazon-cream)] px-5 py-16">
        <div className="max-w-sm mx-auto">
          {sazonSetupError && !sazonSetupLoading
            ? <ErrorState message={sazonSetupError} onRetry={() => void refreshSazonSetup()} />
            : <LoadingState label="Setting your table…" />}
        </div>
        <AppToaster />
      </div>
    );
  }
  if (!sazonSetup.configured) {
    return <Navigate to={user?.role === 'coach' ? '/coach' : '/onboarding'} replace />;
  }

  return (
    <div className="min-h-screen bg-[var(--sazon-cream)]">
      <div
        className="relative max-w-[430px] md:max-w-[640px] mx-auto md:min-h-screen md:shadow-sm bg-white text-gray-900 overflow-x-hidden"
      >
        <AnimatedOutlet />
        <BottomNav />
        <AppToaster />
      </div>
    </div>
  );
}
