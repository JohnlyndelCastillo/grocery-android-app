import { History, House, ListChecks, Settings, type LucideIcon } from "lucide-react";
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
    icon: ListChecks,
  },
  {
    tab: "history",
    label: "History",
    icon: History,
  },
  {
    tab: "settings",
    label: "Settings",
    icon: Settings,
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
            aria-label={label}
            title={label}
            aria-current={selected ? "page" : undefined}
            onClick={() => onNavigate(tab)}
          >
            <span className="nav-icon" aria-hidden="true">
              <Icon size={22} strokeWidth={selected ? 2.25 : 1.75} />
            </span>
          </button>
        );
      })}
    </nav>
  );
}
