import { useId, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronUp, RotateCcw, SlidersHorizontal } from 'lucide-react';

interface ExpandableFilterPanelProps {
  title?: string;
  summary: string;
  activeCount?: number;
  defaultExpanded?: boolean;
  expanded?: boolean;
  onExpandedChange?: (next: boolean) => void;
  onReset?: () => void;
  resetLabel?: string;
  headerActions?: ReactNode;
  quickSlot?: ReactNode;
  ariaLabel?: string;
  children: ReactNode;
}

export function ExpandableFilterPanel({
  title = 'Filter',
  summary,
  activeCount = 0,
  defaultExpanded = false,
  expanded: controlledExpanded,
  onExpandedChange,
  onReset,
  resetLabel = 'Reset',
  headerActions,
  quickSlot,
  ariaLabel,
  children,
}: ExpandableFilterPanelProps) {
  const [internalExpanded, setInternalExpanded] = useState(defaultExpanded);
  const panelId = useId();

  const isControlled = controlledExpanded !== undefined;
  const isExpanded = isControlled ? controlledExpanded : internalExpanded;

  const handleToggle = () => {
    const next = !isExpanded;
    if (!isControlled) {
      setInternalExpanded(next);
    }
    onExpandedChange?.(next);
  };

  const showReset = Boolean(onReset && activeCount > 0);

  return (
    <section
      aria-label={ariaLabel || title}
      className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white px-4 py-3 shadow-[0_2px_8px_rgba(34,34,34,0.08)]"
    >
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 min-w-0">
          <button
            type="button"
            onClick={handleToggle}
            aria-expanded={isExpanded}
            aria-controls={panelId}
            className={`min-h-[40px] inline-flex items-center gap-2 rounded-lg border-[0.4px] border-[#222222] px-3.5 py-1.5 text-sm font-extrabold whitespace-nowrap shrink-0 transition-colors ${
              isExpanded
                ? 'bg-[#FFEB2B] text-[#222222] hover:bg-[#FFB81C]'
                : 'bg-white text-[#222222] hover:bg-[#FFFDF5]'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4 shrink-0" />
            <span>{title}</span>
            {isExpanded ? (
              <ChevronUp className="h-4 w-4 shrink-0" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0" />
            )}
          </button>

          <p className="text-xs sm:text-sm font-semibold text-neutral-700 leading-snug min-w-0">
            {activeCount > 0 && (
              <span className="font-extrabold text-[#222222]">
                {activeCount} filter aktif ·{' '}
              </span>
            )}
            <span>{summary}</span>
          </p>
        </div>

        {(showReset || headerActions) && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {showReset && (
              <button
                type="button"
                onClick={onReset}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border-[0.4px] border-[#222222]/70 bg-white px-3 py-1.5 text-xs font-extrabold text-[#222222] hover:bg-[#FFFDF5] whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                <span>{resetLabel}</span>
              </button>
            )}
            {headerActions}
          </div>
        )}
      </div>

      {isExpanded && (
        <div
          id={panelId}
          className="mt-3 pt-3.5 border-t-[0.4px] border-[#222222]/20 space-y-4"
        >
          {quickSlot && <div>{quickSlot}</div>}
          <div>{children}</div>
        </div>
      )}
    </section>
  );
}
