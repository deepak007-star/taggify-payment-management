import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * Taggify logo. The wordmark has a light-background version (charcoal letters) and a
 * dark-background version (white letters); the theme class picks one. The "TA" mark is
 * used where there is no room for the wordmark (collapsed sidebar).
 * Source files: public/brand/, copied from the invoice-taggify project.
 */
const WORD = { width: 3650, height: 707 };

export function BrandWordmark({ className, forceDark, priority }: { className?: string; forceDark?: boolean; priority?: boolean }) {
  if (forceDark) {
    return <Image src="/brand/taggify-logo-dark.png" alt="Taggify" {...WORD} priority={priority} draggable={false} className={cn("block h-6 w-auto select-none", className)} />;
  }
  return (
    <>
      <Image src="/brand/taggify-logo-light.png" alt="Taggify" {...WORD} priority={priority} draggable={false} className={cn("block h-6 w-auto select-none dark:hidden", className)} />
      <Image src="/brand/taggify-logo-dark.png" alt="" aria-hidden="true" {...WORD} priority={priority} draggable={false} className={cn("hidden h-6 w-auto select-none dark:block", className)} />
    </>
  );
}

export function BrandMark({ className }: { className?: string }) {
  return (
    <>
      <Image src="/brand/taggify-mark-light.png" alt="Taggify" width={512} height={512} draggable={false} className={cn("block size-9 select-none dark:hidden", className)} />
      <Image src="/brand/taggify-mark-dark.png" alt="" aria-hidden="true" width={512} height={512} draggable={false} className={cn("hidden size-9 select-none dark:block", className)} />
    </>
  );
}
