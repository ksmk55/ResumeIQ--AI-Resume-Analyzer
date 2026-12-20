import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors",
  {
    variants: {
      variant: {
        default: "bg-[var(--primary)]/12 text-blue-700 dark:text-blue-300",
        secondary: "bg-[var(--muted)] text-[var(--muted-foreground)]",
        success:
          "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
        warning:
          "bg-amber-500/12 text-amber-700 dark:text-amber-300",
        destructive:
          "bg-red-500/12 text-red-700 dark:text-red-300",
        outline:
          "border border-[var(--border)] text-[var(--foreground)]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
