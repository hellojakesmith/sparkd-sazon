import { useRef } from 'react';
import { Plus, User, Users, Dumbbell, CalendarDays } from 'lucide-react';
import { NavLink, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'motion/react';
import { spring, tap, triggerHaptic } from '../lib/motion';

export function BottomNav() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const prevActive = useRef<string | null>(null);

  const leftLinks = [
    { to: '/profile', icon: User, label: 'Profile' },
    { to: '/community', icon: Users, label: 'Community' },
  ];

  const rightLinks = [
    { to: '/ai', icon: Dumbbell, label: 'AI Coach' },
    { to: '/meal-planner', icon: CalendarDays, label: 'Meal Planner' },
  ];

  const isCoachActive = pathname.startsWith('/ai');

  const handleNavClick = (to: string) => {
    if (prevActive.current !== to) {
      triggerHaptic('light');
      prevActive.current = to;
    }
  };

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-50 bg-[#FFFFFF]/95 backdrop-blur-md border-t border-[#EDE6DF] sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-[430px]"
      style={{
        boxShadow: '0 -10px 28px rgba(0,0,0,0.07)',
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
      }}
    >
      <div className="flex items-stretch h-[72px]">
        {leftLinks.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            end={link.to === '/profile'}
            className="flex-1 flex items-center justify-center"
            onClick={() => handleNavClick(link.to)}
          >
            {({ isActive }) => (
              <motion.div
                whileTap={tap.icon}
                transition={spring.snappy}
                className={`relative flex flex-col items-center justify-center gap-1 w-full h-full ${
                  isActive ? 'text-[#2F5D50]' : 'text-gray-400'
                }`}
              >
                {isActive && (
                  <motion.div
                    layoutId="bottom-nav-active-pill"
                    layout
                    className="absolute top-2 bottom-2 left-2 right-2 rounded-[18px] bg-[#EDF4F2]"
                    transition={spring.snappy}
                  />
                )}

                <motion.div
                  animate={
                    isActive
                      ? { scale: [1, 1.15, 0.95, 1], y: [0, -3, 1, 0] }
                      : { scale: 1, y: 0 }
                  }
                  transition={spring.bouncy}
                  className="relative z-10"
                >
                  <link.icon
                    className="w-[22px] h-[22px]"
                    strokeWidth={isActive ? 2.5 : 1.8}
                  />
                </motion.div>
                <span
                  className={`relative z-10 text-[9px] tracking-wide leading-none ${
                    isActive ? 'font-bold text-[#2F5D50]' : 'font-medium text-gray-400'
                  }`}
                >
                  {link.label}
                </span>
              </motion.div>
            )}
          </NavLink>
        ))}

        <NavLink
          to="/log"
          className="flex-1 flex items-center justify-center"
          onClick={() => handleNavClick('/log')}
        >
          {({ isActive }) => (
            <motion.div
              whileTap={tap.icon}
              transition={spring.snappy}
              className={`flex flex-col items-center justify-center gap-1 w-full h-full ${
                isActive ? 'text-[#2F5D50]' : 'text-gray-400'
              }`}
            >
              <motion.div
                animate={
                  isActive
                    ? { scale: [1, 1.06, 1] }
                    : { scale: 1 }
                }
                transition={{ duration: 0.32 }}
                className="bg-[#2F5D50] text-white rounded-full w-[38px] h-[38px] flex items-center justify-center shadow-[0_10px_22px_rgba(47,93,80,0.28)]"
              >
                <motion.div
                  animate={isActive ? { rotate: 90 } : { rotate: 0 }}
                  transition={spring.snappy}
                >
                  <Plus className="w-4 h-4" strokeWidth={2.5} />
                </motion.div>
              </motion.div>
              <span
                className={`text-[9px] tracking-wide leading-none ${
                  isActive ? 'font-bold text-[#2F5D50]' : 'font-medium text-gray-400'
                }`}
              >
                Food Logger
              </span>
            </motion.div>
          )}
        </NavLink>

        {rightLinks.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            className="flex-1 flex items-center justify-center"
            onClick={() => handleNavClick(link.to)}
          >
            {({ isActive }) => {
              const active = link.to === '/ai' ? isCoachActive : isActive;

              return (
                <motion.div
                  whileTap={tap.icon}
                  transition={spring.snappy}
                  className={`relative flex flex-col items-center justify-center gap-1 w-full h-full ${
                    active ? 'text-[#2F5D50]' : 'text-gray-400'
                  }`}
                >
                  {active && (
                    <motion.div
                      layoutId="bottom-nav-active-pill"
                      layout
                      className="absolute top-2 bottom-2 left-2 right-2 rounded-[18px] bg-[#EDF4F2]"
                      transition={spring.snappy}
                    />
                  )}

                  <motion.div
                    animate={
                      active
                        ? { scale: [1, 1.15, 0.95, 1], y: [0, -3, 1, 0] }
                        : { scale: 1, y: 0 }
                    }
                    transition={spring.bouncy}
                    className="relative z-10"
                  >
                    <link.icon
                      className="w-[22px] h-[22px]"
                      strokeWidth={active ? 2.5 : 1.8}
                    />
                  </motion.div>
                  <span
                    className={`relative z-10 text-[9px] tracking-wide leading-none ${
                      active ? 'font-bold text-[#2F5D50]' : 'font-medium text-gray-400'
                    }`}
                  >
                    {link.label}
                  </span>
                </motion.div>
              );
            }}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
