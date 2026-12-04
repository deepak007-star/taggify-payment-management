import type { NextFunction, Request, RequestHandler, Response } from "express";

/** Wraps an async handler so rejections reach the error handler. */
export function handler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void> | void,
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

/** Serialise Date fields to ISO strings for JSON responses. */
export function iso(d: Date | null | undefined): string | null {
  return d ? d.toISOString() : null;
}
