import { useRef, useState } from 'react';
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
        {outlet}
      </motion.div>
    </AnimatePresence>
  );
}
