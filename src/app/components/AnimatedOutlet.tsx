import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation, useOutlet } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { spring } from '../lib/motion';

/**
 * Tab-order map for directional page transitions.
 * Lower index = "further left" in the nav.
 */
const TAB_ORDER: Record<string, number> = {
  '/today': 0,
  '/menu': 1,
  '/log': 2,
  '/my-day': 3,
  '/planner': 4,
  '/profile': 5,
};

function getTabIndex(pathname: string): number | null {
  for (const [prefix, idx] of Object.entries(TAB_ORDER)) {
    if (pathname === prefix || pathname.startsWith(prefix + '/')) return idx;
  }
  return null;
}

/** A render crash is a plain, recoverable screen — never a blank page. */
class RouteErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="min-h-screen bg-[var(--sazon-cream)] px-5 pt-16">
        <div className="max-w-sm mx-auto bg-white rounded-[24px] border border-[var(--sazon-border)] p-8 text-center space-y-4">
          <p className="text-[15px] font-semibold text-[var(--sazon-espresso)]">That screen didn't load</p>
          <p className="text-sm text-[var(--sazon-muted)]">Nothing you logged is lost. Try again, or head back to your day.</p>
          <div className="flex justify-center gap-3">
            <button onClick={() => this.setState({ failed: false })}
              className="rounded-full border border-[var(--sazon-border)] px-4 py-2 text-sm font-extrabold text-[var(--sazon-espresso)]">Try again</button>
            <a href="/today" className="rounded-full bg-[var(--sazon-espresso)] px-4 py-2 text-sm font-extrabold text-white">Back to Today</a>
          </div>
        </div>
      </div>
    );
  }
}

export function AnimatedOutlet() {
  const location = useLocation();
  const outlet = useOutlet();
  const prevTabIndex = useRef<number | null>(null);
  const [animating, setAnimating] = useState(false);

  const currentTab = getTabIndex(location.pathname);
  const direction =
    currentTab !== null && prevTabIndex.current !== null
      ? currentTab > prevTabIndex.current
        ? 1
        : currentTab < prevTabIndex.current
          ? -1
          : 0
      : 0;

  // Update ref after computing direction
  if (currentTab !== null) {
    prevTabIndex.current = currentTab;
  }

  // Use pathname root segment as a stable key so sub-routes within the same
  // tab (e.g. /profile and /profile/:username) don't re-trigger the animation.
  const routeKey = '/' + (location.pathname.split('/')[1] || '');

  const xOffset = direction !== 0 ? 20 * direction : 0;

  // A new screen starts at its top — keeping Today's scroll position
  // could land her below a shorter screen, which reads as a blank page.
  useEffect(() => { window.scrollTo(0, 0); }, [location.pathname]);

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={routeKey}
        initial={{ opacity: 0, x: xOffset, y: direction === 0 ? 6 : 0 }}
        animate={{ opacity: 1, x: 0, y: 0 }}
        exit={{ opacity: 0, x: -xOffset, y: direction === 0 ? -6 : 0 }}
        transition={{ ...spring.gentle, duration: 0.22 }}
        onAnimationStart={() => setAnimating(true)}
        onAnimationComplete={() => setAnimating(false)}
        style={animating ? { willChange: 'opacity, transform' } : undefined}
      >
        <RouteErrorBoundary key={routeKey}>{outlet}</RouteErrorBoundary>
      </motion.div>
    </AnimatePresence>
  );
}
