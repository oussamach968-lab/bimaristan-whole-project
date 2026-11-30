import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center font-medium transition-colors",
  {
    variants: {
      variant: {
        /** Hero eyebrow: #2563EB, 20px radius, 18px Poppins Medium */
        hero: "rounded-pill bg-primary px-4 py-0.5 text-lg text-primary-foreground",
        /** Course year pill: #E5EEFF, blue 14px text */
        year: "rounded-card bg-tint px-2.5 py-px text-sm text-primary dark:text-primary",
      },
    },
    defaultVariants: { variant: "year" },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
