import type { RequestHandler } from "express";
import type { ZodType } from "zod";
import { AppError } from "../lib/errors.js";

type Source = "body" | "query" | "params";

/**
 * Validates one part of the request with a Zod schema and stores the parsed value
 * on res.locals[source]. Handlers read res.locals.body etc., never req.body.
 */
export function validate<T>(source: Source, schema: ZodType<T>): RequestHandler {
  return (req, res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const first = result.error.issues[0];
      const field = first?.path.map(String).join(".") || undefined;
      next(
        new AppError(400, "validation_error", first?.message ?? "Invalid input", {
          field,
          details: {
            issues: result.error.issues.map((i) => ({ path: i.path.map(String).join("."), message: i.message })),
          },
        }),
      );
      return;
    }
    res.locals[source] = result.data;
    next();
  };
}
