import { useApp } from './context/AppContext';
import { Capacitor } from '@capacitor/core';
import { Onboarding } from './screens/Onboarding';
import { BottomNav } from './components/BottomNav';
import { AnimatedOutlet } from './components/AnimatedOutlet';
import { Toaster } from './components/ui/sonner';

export function Layout() {
  const { onboardingComplete } = useApp();
  const isNative = Capacitor.isNativePlatform();

  if (!onboardingComplete) {
    return <Onboarding />;
  }

  // On native (iOS/iPad), use full screen width — no phone-column framing
  if (isNative) {
    return (
      <div className="min-h-screen bg-white">
        <div className="relative mx-auto w-full max-w-[640px] min-h-screen bg-white text-gray-900 overflow-x-hidden">
          <AnimatedOutlet />
          <BottomNav />
          <Toaster
            theme="light"
            position="top-center"
            offset="max(env(safe-area-inset-top), 16px)"
            toastOptions={{
              style: {
                background: '#fff',
                border: '1px solid #E5E7EB',
                color: '#111111',
              },
            }}
          />
        </div>
      </div>
    );
  }

  // On web: responsive — phone column on mobile, wider centered on tablet/desktop
  return (
    <div className="min-h-screen bg-white">
      <div className="relative max-w-[430px] md:max-w-[640px] mx-auto md:min-h-screen md:shadow-sm bg-white text-gray-900 overflow-x-hidden">
        <AnimatedOutlet />
        <BottomNav />
        <Toaster
          theme="light"
          position="top-center"
          offset="max(env(safe-area-inset-top), 16px)"
          toastOptions={{
            style: {
              background: '#fff',
              border: '1px solid #E5E7EB',
              color: '#111111',
            },
          }}
        />
      </div>
    </div>
  );
}
