import Icon from './Icon';
import { cn } from '../utils/cn';
import { CATEGORY_META } from '../utils/constants';
import { categoryHex, categoryIconName, categoryLabel } from '../utils/format';

/**
 * A category glyph in its own colour, on a tinted disc. Sizes are fixed so
 * cards, tables and map popups all line up.
 */
export default function CategoryIcon({ category, size = 'md', className = '', withLabel = false }) {
  const meta = CATEGORY_META[category];
  const hex = categoryHex(category);
  const label = categoryLabel(category);

  const dims = {
    sm: { box: 'h-7 w-7 rounded-lg', icon: 15 },
    md: { box: 'h-10 w-10 rounded-xl', icon: 20 },
    lg: { box: 'h-12 w-12 rounded-2xl', icon: 24 },
  }[size] || { box: 'h-10 w-10 rounded-xl', icon: 20 };

  const disc = (
    <span
      className={cn('inline-flex shrink-0 items-center justify-center', dims.box, className)}
      style={{ backgroundColor: `${hex}18`, color: hex }}
      aria-hidden={withLabel ? 'true' : undefined}
      role={withLabel ? undefined : 'img'}
      aria-label={withLabel ? undefined : label}
      title={withLabel ? undefined : label}
    >
      <Icon name={meta?.icon || categoryIconName(category)} size={dims.icon} strokeWidth={1.8} />
    </span>
  );

  if (!withLabel) return disc;

  return (
    <span className="inline-flex items-center gap-2">
      {disc}
      <span className="text-sm font-semibold text-ink">{label}</span>
    </span>
  );
}
