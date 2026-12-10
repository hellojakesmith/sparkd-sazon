import { Loader2, Search } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';

import { FoodListItem } from '../FoodListItem';
import { Input } from '../ui/input';
import type { FoodItem } from '../../types';

interface SearchModePanelProps {
  searchQuery: string;
  isSearching: boolean;
  hasSearched: boolean;
  foods: FoodItem[];
  shouldShowSearchStatus: boolean;
  searchPlaceholder: string;
  typeToSearchText: string;
  searchingText: string;
  resultsText: string;
  noResultsText: string;
  onSearchQueryChange: (value: string) => void;
  onFoodSelect: (food: FoodItem) => void;
  className?: string;
}

const SPRING = { type: 'spring', damping: 24, stiffness: 340 } as const;
const SOFT_SPRING = { type: 'spring', damping: 28, stiffness: 260 } as const;

export function SearchModePanel({
  searchQuery,
  isSearching,
  hasSearched,
  foods,
  shouldShowSearchStatus,
  searchPlaceholder,
  typeToSearchText,
  searchingText,
  resultsText,
  noResultsText,
  onSearchQueryChange,
  onFoodSelect,
  className,
}: SearchModePanelProps) {
  const [isFocused, setIsFocused] = useState(false);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={SOFT_SPRING}
      className={className}
    >
      <motion.div
        animate={{
          scale: isFocused ? 1.01 : 1,
          boxShadow: isFocused
            ? '0 14px 28px rgb(var(--sazon-burgundy-rgb)/0.14)'
            : '0 0 0 rgba(0,0,0,0)',
        }}
        transition={SPRING}
        className="relative rounded-[18px] mb-4"
      >
        {isSearching ? (
          <Loader2 className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[var(--sazon-burgundy)] animate-spin" />
        ) : (
          <Search
            className={`absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 transition-colors ${
              isFocused ? 'text-[var(--sazon-burgundy)]' : 'text-[var(--sazon-faint)]'
            }`}
          />
        )}

        <Input
          value={searchQuery}
          onChange={(e) => onSearchQueryChange(e.target.value)}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          placeholder={searchPlaceholder}
          className="pl-12 h-12 bg-[var(--sazon-surface)] border border-[var(--sazon-border)] text-[var(--sazon-espresso)] placeholder:text-[var(--sazon-faint)] rounded-[16px] focus:bg-white focus:border-[var(--sazon-burgundy)]/35 transition-all focus:shadow-[0_0_0_4px_rgb(var(--sazon-burgundy-rgb)/0.09)]"
        />
      </motion.div>

      <div>
        {shouldShowSearchStatus && (
          <motion.h2
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={SOFT_SPRING}
            className="text-sm text-[var(--sazon-muted)] uppercase tracking-wide mb-3"
          >
            {!hasSearched ? typeToSearchText : isSearching ? searchingText : foods.length > 0 ? resultsText : noResultsText}
          </motion.h2>
        )}

        <div className="space-y-3">
          {foods.map((food, index) => (
            <motion.div
              key={food.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...SOFT_SPRING, delay: index * 0.03 }}
            >
              <FoodListItem
                food={food}
                onClick={() => onFoodSelect(food)}
              />
            </motion.div>
          ))}
        </div>
      </div>
    </motion.div>
  );
}
