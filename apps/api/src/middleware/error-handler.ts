import type { ErrorRequestHandler } from "express";
import type { ApiErrorBody } from "@taggify/shared";
import { AppError } from "../lib/errors.js";

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    const body: ApiErrorBody = {
      error: { code: err.code, message: err.message, field: err.field, details: err.details },
    };
    res.status(err.status).json(body);
    return;
  }

  // Malformed JSON body
  if (err && typeof err === "object" && "type" in err && (err as { type?: string }).type === "entity.parse.failed") {
    res.status(400).json({ error: { code: "invalid_json", message: "Request body is not valid JSON" } });
    return;
  }

  console.error(err);
  res.status(500).json({ error: { code: "internal_error", message: "Something went wrong. Please try again." } });
};
