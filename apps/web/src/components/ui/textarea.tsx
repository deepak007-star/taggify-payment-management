import * as React from "react"
import { cn } from "cn"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex field-sizing-content min-h-20 w-full rounded-md border border-input bg-card px-3 py-2.5 text-[14px] text-foreground transition-[border-color,box-shadow] duration-150 ease-out outline-none placeholder:text-faint focus-visible:border-ring focus-visible:shadow-focus disabled:cursor-not-allowed disabled:bg-muted aria-invalid:border-destructive",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
