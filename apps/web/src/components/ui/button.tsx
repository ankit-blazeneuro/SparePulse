import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-medium select-none touch-manipulation transition-all focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "border-0 bg-[linear-gradient(180deg,#BCEF7A_0%,#ABE762_55%,#96D949_100%)] bg-origin-border text-primary-foreground shadow-[0px_0.5px_1.5px_rgba(17,24,39,0.18),inset_0px_0.8px_0px_-0.25px_rgba(255,255,255,0.55)] hover:brightness-105 active:brightness-95 focus-visible:shadow-[inset_0px_0.8px_0px_-0.25px_rgba(255,255,255,0.55),0px_0.5px_1.5px_rgba(17,24,39,0.18),0px_0px_0px_3.5px_rgba(171,231,98,0.55)]",
        destructive:
          "bg-destructive text-destructive-foreground shadow-sm hover:bg-destructive/90 focus-visible:ring-1 focus-visible:ring-ring",
        outline:
          "border border-input bg-background shadow-sm hover:bg-accent hover:text-accent-foreground focus-visible:ring-1 focus-visible:ring-ring",
        secondary:
          "bg-secondary text-secondary-foreground shadow-sm hover:bg-secondary/80 focus-visible:ring-1 focus-visible:ring-ring",
        ghost: "hover:bg-accent hover:text-accent-foreground focus-visible:ring-1 focus-visible:ring-ring",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-[14px] py-[6px]",
        sm: "h-8 rounded-full px-3.5 text-xs",
        lg: "h-10 rounded-full px-6",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button"
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }
