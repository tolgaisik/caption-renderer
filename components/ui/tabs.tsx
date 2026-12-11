"use client";

import {
  createContext,
  useContext,
  useId,
  type HTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import type { LucideIcon } from "lucide-react";

type TabsContextValue = {
  baseId: string;
  value: string;
  onValueChange: (value: string) => void;
};

const TabsContext = createContext<TabsContextValue | null>(null);

function useTabsContext() {
  const context = useContext(TabsContext);
  if (!context) {
    throw new Error("Tab components must be used inside <Tabs>");
  }
  return context;
}

type TabsProps = {
  value: string;
  onValueChange: (value: string) => void;
  children: ReactNode;
  className?: string;
};

export function Tabs({
  value,
  onValueChange,
  children,
  className = "",
}: TabsProps) {
  const baseId = useId();

  return (
    <TabsContext.Provider value={{ baseId, value, onValueChange }}>
      <div className={className}>{children}</div>
    </TabsContext.Provider>
  );
}

type TabsListProps = HTMLAttributes<HTMLDivElement> & {
  label: string;
};

export function TabsList({
  label,
  className = "",
  children,
  ...props
}: TabsListProps) {
  const { onValueChange } = useTabsContext();

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const tabs = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>(
        '[role="tab"]:not([aria-disabled="true"])',
      ),
    );
    const currentIndex = tabs.indexOf(
      document.activeElement as HTMLButtonElement,
    );
    if (currentIndex === -1) return;

    const nextIndex =
      event.key === "ArrowRight"
        ? (currentIndex + 1) % tabs.length
        : event.key === "ArrowLeft"
          ? (currentIndex - 1 + tabs.length) % tabs.length
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? tabs.length - 1
              : null;

    if (nextIndex === null) return;

    event.preventDefault();
    tabs[nextIndex].focus();
    onValueChange(tabs[nextIndex].dataset.value ?? "");
  }

  return (
    <div
      role="tablist"
      aria-label={label}
      onKeyDown={handleKeyDown}
      className={`flex items-stretch gap-1 overflow-x-auto border-b border-[#eceef0] px-2 dark:border-[#292c30] sm:px-3 ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

type TabProps = {
  value: string;
  icon: LucideIcon;
  children: ReactNode;
};

export function Tab({ value, icon: Icon, children }: TabProps) {
  const { baseId, value: selectedValue, onValueChange } = useTabsContext();
  const isSelected = selectedValue === value;

  return (
    <button
      type="button"
      role="tab"
      id={`${baseId}-tab-${value}`}
      aria-selected={isSelected}
      aria-controls={`${baseId}-panel-${value}`}
      tabIndex={isSelected ? 0 : -1}
      data-value={value}
      onClick={() => onValueChange(value)}
      className={`-mb-px inline-flex flex-1 items-center justify-center gap-2 border-b-2 px-3 py-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 sm:flex-none ${
        isSelected
          ? "border-[#25282d] text-[#25282d] dark:border-[#e9ebee] dark:text-white"
          : "border-transparent text-[#757a82] hover:border-[#c9cdd3] hover:text-[#33363b] dark:text-[#9b9fa7] dark:hover:border-[#4a4f56] dark:hover:text-[#e7e9ec]"
      }`}
    >
      <Icon aria-hidden="true" className="size-4" />
      {children}
    </button>
  );
}

type TabsPanelProps = HTMLAttributes<HTMLDivElement> & {
  value: string;
};

export function TabsPanel({
  value,
  className = "",
  children,
  ...props
}: TabsPanelProps) {
  const { baseId, value: selectedValue } = useTabsContext();
  if (selectedValue !== value) return null;

  return (
    <div
      role="tabpanel"
      id={`${baseId}-panel-${value}`}
      aria-labelledby={`${baseId}-tab-${value}`}
      className={className}
      {...props}
    >
      {children}
    </div>
  );
}
