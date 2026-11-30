import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * Auth input from Figma: 52px tall, #E5EEFF fill, rgba(0,0,0,.3) border,
 * 10px radius, 15px Poppins placeholder at 50% ink.
 */
const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "flex h-[52px] w-full rounded-card border border-black/30 bg-tint px-5 text-[15px] font-medium text-ink transition-colors",
          "placeholder:text-ink/50 dark:border-white/20 dark:text-foreground dark:placeholder:text-foreground/50",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          "disabled:cursor-not-allowed disabled:opacity-50",
          className
        )}
        ref={ref}
        {...props}
      />
    );
  }
);
Input.displayName = "Input";

export { Input };
