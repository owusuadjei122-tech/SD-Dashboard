import * as React from "react";
import { cn } from "@/lib/utils";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "default" | "outline" | "ghost" | "destructive";
  size?: "default" | "sm" | "lg" | "icon";
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "default", size = "default", ...props }, ref) => (
    <button
      ref={ref}
      className={cn(
        "inline-flex items-center justify-center rounded-[10px] font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50",
        {
          "bg-primary text-primary-foreground shadow-sm hover:opacity-90 active:scale-[0.98]":
            variant === "default",
          "border border-border bg-card text-foreground hover:bg-muted": variant === "outline",
          "text-foreground/80 hover:bg-muted": variant === "ghost",
          "bg-destructive text-destructive-foreground hover:opacity-90": variant === "destructive",
        },
        {
          "h-10 px-4 text-[14px]": size === "default",
          "h-8 px-3 text-[13px]": size === "sm",
          "h-11 px-6 text-[15px]": size === "lg",
          "h-9 w-9": size === "icon",
        },
        className
      )}
      {...props}
    />
  )
);
Button.displayName = "Button";

export { Button };
