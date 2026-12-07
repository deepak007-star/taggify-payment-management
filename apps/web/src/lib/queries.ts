"use client";

import { useMutation, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { toast } from "sonner";
import { errorMessage } from "./api";

/**
 * Mutation with the standard toast + cache invalidation behaviour. The toast and onSuccess
 * (which usually closes the form) run straight away; lists refresh in the background, so a
 * save never waits for refetches.
 */
export function useAppMutation<TInput, TOutput>(
  fn: (input: TInput) => Promise<TOutput>,
  options: {
    invalidate: QueryKey[];
    success?: (out: TOutput) => string | undefined;
    onSuccess?: (out: TOutput) => void;
    /** Return true to suppress the error toast (the form shows it inline). */
    onError?: (err: unknown) => boolean | void;
  },
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (out) => {
      for (const key of options.invalidate) void queryClient.invalidateQueries({ queryKey: key });
      const msg = options.success?.(out);
      if (msg) toast.success(msg);
      options.onSuccess?.(out);
    },
    onError: (err) => {
      if (options.onError?.(err)) return;
      toast.error(errorMessage(err));
    },
  });
}
