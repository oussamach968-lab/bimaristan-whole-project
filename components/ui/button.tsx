import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

/**
 * Button variants map 1:1 to the styles in the Figma file:
 *  - primary:   #2563EB filled, 10px radius (hero "Explore Courses")
 *  - outline:   white + 0.5px black border (hero "Join as instructor")
 *  - dark:      #1E1729 navbar "Signup"
 *  - ghost:     white navbar "Login"
 *  - plan:      #2563EB, 7px radius, rgba(37,99,235,.5) border (pricing / CTA)
 *  - planGhost: white, 7px radius, blue border ("Start Basic plan")
 *  - submit:    black, 10px radius (login "Sign in")
 */
const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary:
          "rounded-card bg-primary font-bold text-primary-foreground hover:bg-primary/90",
        outline:
          "rounded-card border border-black/60 bg-white font-bold text-ink hover:bg-black/5 dark:border-white/40 dark:bg-transparent dark:text-foreground dark:hover:bg-white/10",
        dark: "rounded-card bg-ink-soft text-white hover:bg-ink-soft/90 dark:bg-white dark:text-ink dark:hover:bg-white/90",
        ghost:
          "rounded-card bg-white text-ink shadow-card hover:bg-black/5 dark:bg-card dark:text-foreground dark:hover:bg-white/10",
        plan: "rounded-btn border border-primary/50 bg-primary text-white hover:bg-primary/90",
        planGhost:
          "rounded-btn border border-primary/50 bg-white text-ink hover:bg-tint dark:bg-transparent dark:text-foreground",
        submit:
          "rounded-card border border-black/30 bg-black text-xl text-white hover:bg-black/85 dark:border-white/20 dark:bg-white dark:text-ink dark:hover:bg-white/90",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-12 px-6 text-[15px]",
        sm: "h-[38px] px-5 text-base",
        lg: "h-[62px] px-8 text-2xl",
        xl: "h-[52px] w-full",
        pill: "h-[38px] min-w-[102px] px-4 text-xl",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
