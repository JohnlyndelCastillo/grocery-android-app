import { History, House, List, SlidersHorizontal, type LucideIcon } from "lucide-react";
import type { AppTab } from "../routes";

interface BottomNavProps {
  active: AppTab;
  onNavigate(tab: AppTab): void;
}

const items: { tab: AppTab; label: string; icon: LucideIcon }[] = [
  {
    tab: "home",
    label: "Home",
    icon: House,
  },
  {
    tab: "lists",
    label: "Lists",
    icon: List,
  },
  {
    tab: "history",
    label: "History",
    icon: History,
  },
  {
    tab: "settings",
    label: "Settings",
    icon: SlidersHorizontal,
  },
];

export function BottomNav({ active, onNavigate }: BottomNavProps) {
  return (
    <nav id="bottom-nav" className="bottom-nav" aria-label="Main navigation">
      {items.map(({ tab, label, icon: Icon }) => {
        const selected = tab === active;
        return (
          <button
            key={tab}
            id={`nav-${tab}`}
            className={`nav-item${selected ? " active" : ""}`}
            type="button"
            aria-current={selected ? "page" : undefined}
            onClick={() => onNavigate(tab)}
          >
            <span className="nav-icon" aria-hidden="true">
              <Icon size={21} strokeWidth={1.8} />
            </span>
            {label}
          </button>
        );
      })}
    </nav>
  );
}
