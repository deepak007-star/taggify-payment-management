"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { formatINRPlain, parseMoneyInput } from "@taggify/shared";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

/**
 * One form pattern (DESIGN.md §6.4): full-height sheet on mobile, right-side sheet from 768px,
 * label above every field, errors under the field, primary button pinned at the bottom.
 */
export function FormSheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  dirty,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer: ReactNode;
  /** When true, closing asks for confirmation. */
  dirty?: boolean;
}) {
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next && dirty && !window.confirm("Discard your changes?")) return;
        onOpenChange(next);
      }}
    >
      <SheetContent
        side="right"
        className="w-full gap-0 p-0 sm:max-w-full md:max-w-[480px] data-[side=right]:sm:max-w-full md:data-[side=right]:max-w-[480px]"
      >
        <SheetHeader className="border-b border-divider px-6 py-5 pr-14">
          <SheetTitle>{title}</SheetTitle>
          {description ? <SheetDescription>{description}</SheetDescription> : <SheetDescription className="sr-only">{title}</SheetDescription>}
        </SheetHeader>
        <div className="flex-1 overflow-y-auto px-6 py-6">{children}</div>
        <div className="border-t border-divider bg-muted/40 px-6 py-4 pb-safe">{footer}</div>
      </SheetContent>
    </Sheet>
  );
}

export function Field({
  label,
  htmlFor,
  error,
  hint,
  children,
  className,
  required,
}: {
  label: string;
  htmlFor: string;
  error?: string;
  hint?: string;
  children: ReactNode;
  className?: string;
  required?: boolean;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={htmlFor} className="text-[13px] font-medium">
        {label}
        {required && <span className="sr-only"> (required)</span>}
      </Label>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} className="text-small text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p className="text-small text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

/** Optional fields live under a disclosure so mandatory ones come first (DESIGN.md §5). */
export function MoreDetails({ children, storageKey = "form.moreDetails" }: { children: ReactNode; storageKey?: string }) {
  const [open, setOpen] = useState(() => typeof window !== "undefined" && window.localStorage.getItem(storageKey) === "1");
  return (
    <Collapsible
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        window.localStorage.setItem(storageKey, v ? "1" : "0");
      }}
      className="mt-2"
    >
      <CollapsibleTrigger className="flex h-[38px] w-full items-center justify-between rounded-md border border-input bg-card px-3 text-[13px] font-semibold hover:bg-muted">
        More details
        <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} aria-hidden />
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-4 pt-4">{children}</CollapsibleContent>
    </Collapsible>
  );
}

/** ₹ prefix, decimal keyboard, right-aligned mono digits, formatted on blur. Value is a plain "50000.00" string. */
export function MoneyInput({
  id,
  value,
  onChange,
  invalid,
  disabled,
  max,
  autoFocus,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
  disabled?: boolean;
  max?: string;
  autoFocus?: boolean;
}) {
  const [text, setText] = useState(() => (value ? formatINRPlain(value) : ""));
  const [focused, setFocused] = useState(false);
  const shown = focused ? text : value ? formatINRPlain(value) : text;

  return (
    <div className="relative">
      <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-mono text-muted-foreground">₹</span>
      <Input
        id={id}
        inputMode="decimal"
        autoComplete="off"
        autoFocus={autoFocus}
        disabled={disabled}
        aria-invalid={invalid}
        aria-describedby={invalid ? `${id}-error` : undefined}
        value={shown}
        onFocus={() => {
          setFocused(true);
          setText(value ? value.replace(/\.00$/, "") : "");
        }}
        onChange={(e) => {
          setText(e.target.value);
          const parsed = parseMoneyInput(e.target.value);
          onChange(parsed ?? e.target.value);
        }}
        onBlur={() => {
          setFocused(false);
          const parsed = parseMoneyInput(text);
          if (parsed) onChange(parsed);
        }}
        className="pl-8 text-right font-mono tabular"
        placeholder="0.00"
        data-max={max}
      />
    </div>
  );
}

export function FormActions({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-2 sm:flex-row-reverse">{children}</div>;
}

/** Lives in the sheet footer, outside the <form>, so it targets the form by id. */
export function SubmitButton({ children, pending, pendingLabel, form }: { children: ReactNode; pending: boolean; pendingLabel?: string; form: string }) {
  return (
    <Button type="submit" form={form} size="lg" className="w-full sm:w-auto" disabled={pending}>
      {pending ? (pendingLabel ?? "Saving…") : children}
    </Button>
  );
}
