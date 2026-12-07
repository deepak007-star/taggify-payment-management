"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Eye, EyeOff, Lock, Mail } from "lucide-react";
import { loginSchema, type LoginInput, type Me } from "@taggify/shared";
import { api, errorMessage } from "@/lib/api";
import { ME_QUERY_KEY } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { Backdrop } from "@/components/shell/backdrop";
import { BrandWordmark } from "@/components/shell/brand";

/** Sign-in: always dark, glass card over an animated backdrop. The app itself follows the user's theme. */
export default function LoginPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const form = useForm<LoginInput>({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" } });

  const onSubmit = form.handleSubmit(async (values) => {
    setServerError(null);
    try {
      const me = await api.post<Me>("/api/auth/login", values);
      queryClient.setQueryData(ME_QUERY_KEY, me);
      router.replace("/");
    } catch (err) {
      setServerError(errorMessage(err));
    }
  });
  const { errors, isSubmitting } = form.formState;

  return (
    <main className="dark relative isolate flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-app-bg px-4 py-10 text-foreground">
      <Backdrop />

      <div className="animate-pop-in relative w-full max-w-[400px] rounded-3xl border border-white/10 bg-white/[0.06] p-5 shadow-2xl backdrop-blur-xl sm:p-7">
        <BrandWordmark forceDark priority className="h-7" />
        <h1 className="mt-5 text-[25px] leading-8 font-bold tracking-tight">Welcome back.</h1>
        <p className="mt-1 text-sm text-muted-foreground">Sign in to your campaigns and every payment against them.</p>

        <form onSubmit={onSubmit} noValidate className="mt-6 space-y-4">
          <div className="space-y-2">
            <label htmlFor="email" className="text-sm font-medium">Email</label>
            <div className="relative">
              <Mail className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <input
                id="email"
                type="email"
                inputMode="email"
                autoComplete="username"
                autoFocus
                placeholder="you@taggify.in"
                aria-invalid={!!errors.email}
                aria-describedby={errors.email ? "email-error" : undefined}
                className={cn(fieldClass, errors.email && "border-destructive/60")}
                {...form.register("email")}
              />
            </div>
            {errors.email && <p id="email-error" className="text-sm text-destructive">{errors.email.message}</p>}
          </div>

          <div className="space-y-2">
            <label htmlFor="password" className="text-sm font-medium">Password</label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Your password"
                aria-invalid={!!errors.password}
                aria-describedby={errors.password ? "password-error" : undefined}
                className={cn(fieldClass, "pr-12", errors.password && "border-destructive/60")}
                {...form.register("password")}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                className="absolute top-1/2 right-2 flex size-9 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-white/10 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              >
                {showPassword ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
              </button>
            </div>
            {errors.password && <p id="password-error" className="text-sm text-destructive">{errors.password.message}</p>}
          </div>

          {serverError && (
            <p role="alert" className="rounded-2xl border border-destructive/40 bg-destructive/15 px-4 py-3 text-sm text-destructive">
              {serverError}
            </p>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="pressable group flex h-12 w-full items-center justify-center gap-2 rounded-full bg-cta text-[15px] font-semibold text-white shadow-[0_8px_30px_-8px_var(--brand)] transition-all hover:brightness-110 hover:shadow-[0_10px_34px_-8px_var(--brand)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
          >
            {isSubmitting ? "Signing in…" : "Sign in"}
            {!isSubmitting && <ArrowRight className="size-5 transition-transform group-hover:translate-x-0.5" aria-hidden />}
          </button>
        </form>

        <p className="mt-5 border-t border-white/10 pt-3.5 text-xs text-muted-foreground">
          Accounts are created by a Super Admin. Forgot your password? Ask them to set a new one.
        </p>
      </div>
    </main>
  );
}

const fieldClass =
  "h-12 w-full rounded-2xl border border-white/10 bg-white/[0.06] pl-10 pr-4 text-[15px] text-foreground placeholder:text-muted-foreground/70 transition-all focus:border-brand/60 focus:bg-white/[0.09] focus:outline-none focus:ring-4 focus:ring-brand/20";
