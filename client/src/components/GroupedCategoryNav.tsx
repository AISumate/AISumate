import { Check, ChevronDown } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useLanguage } from "@/contexts/LanguageContext";
import type { TranslationKey } from "@/lib/i18n";
import {
  DIRECTORY_DIRECT_IDS,
  DIRECTORY_GROUPS,
  directorySection,
} from "@shared/directorySections";

interface GroupedCategoryNavProps {
  activeTab: string;
  onChange: (tabValue: string) => void;
}

/**
 * Two-level category nav: a single compact row of group buttons, each opening
 * a dropdown of its categories. Replaces the 22-pill carousel, which was hard
 * to use (auto-scroll moved targets mid-reach; 22 flat pills never fit a row).
 * Identical on desktop and mobile — Radix DropdownMenu is tap-native and
 * keyboard/ARIA-complete, so nothing here depends on hover or scrolling.
 *
 * "AI Tools" (the default tab / main catalogue) is a direct button; every
 * other tab lives in exactly one group. The group labels reuse the bilingual
 * group* i18n keys shipped with the original design.
 */
/**
 * Home (the default tab) and AI Tools (the main catalogue) are direct buttons.
 * AI Tools keeps the slot it has always had, immediately before the groups.
 */
function labelFor(id: string): TranslationKey {
  const section = directorySection(id);
  if (!section) {
    throw new Error(`Unknown directory section: ${id}`);
  }
  return section.labelKey as TranslationKey;
}

// Smaller pills below `sm` so the level-1 buttons stay compact on a phone.
// With the Home button added there are 8, which wrap to three 343px rows at
// 375px wide (measured 2026-08-31, in Spanish — the longer of the two label
// sets). Two rows is not reachable without truncating real labels: the second
// row overflows by ~25px whatever the order, so don't re-tune the order for it.
const pillBase =
  "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-1 text-xs sm:px-3.5 sm:py-1.5 sm:text-sm font-semibold transition-all cursor-pointer";
const pillActive =
  "bg-primary text-primary-foreground shadow-[0_2px_10px_color-mix(in_srgb,var(--primary)_35%,transparent)]";
const pillInactive =
  "border border-border text-muted-foreground hover:text-foreground hover:border-primary/50 data-[state=open]:text-foreground data-[state=open]:border-primary/50";

export function GroupedCategoryNav({
  activeTab,
  onChange,
}: GroupedCategoryNavProps) {
  const { t } = useLanguage();

  return (
    // top-20 must track the header's h-20, or this bar overlaps it or floats below it.
    <div className="sticky top-20 z-30 border-b border-border bg-background/85 backdrop-blur-md">
      <div className="container flex flex-wrap items-center justify-center gap-1 py-2 sm:gap-1.5 sm:py-2.5">
        {/* Direct buttons: the home page and the main catalogue. */}
        {DIRECTORY_DIRECT_IDS.map(id => (
          <button
            key={id}
            type="button"
            onClick={() => onChange(id)}
            className={`${pillBase} ${activeTab === id ? pillActive : pillInactive}`}
          >
            {t(labelFor(id))}
          </button>
        ))}

        {DIRECTORY_GROUPS.map(group => {
          const containsActive = group.sectionIds.some(id => id === activeTab);
          return (
            <DropdownMenu key={group.labelKey}>
              <DropdownMenuTrigger
                className={`${pillBase} ${containsActive ? pillActive : pillInactive}`}
              >
                {t(group.labelKey as TranslationKey)}
                <ChevronDown className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="min-w-[200px]">
                {group.sectionIds.map(id => {
                  const isActive = id === activeTab;
                  return (
                    <DropdownMenuItem
                      key={id}
                      onSelect={() => onChange(id)}
                      className={
                        isActive
                          ? "text-primary font-semibold data-[highlighted]:text-primary"
                          : ""
                      }
                    >
                      <Check
                        className={`h-4 w-4 shrink-0 ${isActive ? "text-primary opacity-100" : "opacity-0"}`}
                      />
                      {t(labelFor(id))}
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuContent>
            </DropdownMenu>
          );
        })}
      </div>
    </div>
  );
}
