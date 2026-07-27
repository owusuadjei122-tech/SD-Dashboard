"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { Monitor, Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";

const options = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
] as const;

export function ThemeToggle({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  if (!mounted) {
    return (
      <div
        className={cn(
          compact
            ? "h-9 w-9 rounded-[10px] bg-muted"
            : "h-10 w-[168px] rounded-xl bg-muted",
          className
        )}
        aria-hidden
      />
    );
  }

  if (compact) {
    const cycle = () => {
      const order = ["light", "dark", "system"] as const;
      const current = (theme as (typeof order)[number]) || "system";
      const next = order[(order.indexOf(current) + 1) % order.length];
      setTheme(next);
    };

    const active = options.find((o) => o.value === theme) || options[2];
    const Icon = active.icon;

    return (
      <button
        type="button"
        onClick={cycle}
        className={cn(
          "flex h-9 w-9 items-center justify-center rounded-[10px] text-muted-foreground transition hover:bg-muted hover:text-foreground",
          className
        )}
        aria-label={`Theme: ${active.label}. Click to change.`}
        title={`Theme: ${active.label}`}
      >
        <Icon className="h-4 w-4" strokeWidth={1.75} />
      </button>
    );
  }

  return (
    <div
      className={cn(
        "inline-flex rounded-xl border border-border bg-muted/60 p-1",
        className
      )}
      role="group"
      aria-label="Color theme"
    >
      {options.map(({ value, label, icon: Icon }) => {
        const selected = theme === value;
        return (
          <button
            key={value}
            type="button"
            onClick={() => setTheme(value)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] font-semibold transition",
              selected
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
            aria-pressed={selected}
          >
            <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
            {label}
          </button>
        );
      })}
    </div>
  );
}
