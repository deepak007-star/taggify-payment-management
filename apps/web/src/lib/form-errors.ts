import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import { isApiError } from "./api";

/**
 * Puts an API validation error under the matching field, or returns the message for a
 * form-level banner when no field applies.
 */
export function applyApiError<T extends FieldValues>(err: unknown, setError: UseFormSetError<T>, fields: readonly string[]): string | null {
  if (isApiError(err) && err.field && fields.includes(err.field.split(".")[0]!)) {
    setError(err.field.split(".")[0] as Path<T>, { type: "server", message: err.message });
    return null;
  }
  return isApiError(err) ? err.message : "Something went wrong. Please try again.";
}
