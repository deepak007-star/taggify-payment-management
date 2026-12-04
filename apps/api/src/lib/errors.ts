/** Application error carried to the error handler and serialised as ApiErrorBody. */
export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly field?: string;
  readonly details?: Record<string, unknown>;

  constructor(
    status: number,
    code: string,
    message: string,
    options: { field?: string; details?: Record<string, unknown> } = {},
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.field = options.field;
    this.details = options.details;
  }
}

export const badRequest = (code: string, message: string, field?: string, details?: Record<string, unknown>) =>
  new AppError(400, code, message, { field, details });

export const unauthorised = (message = "Sign in to continue") => new AppError(401, "unauthorised", message);

export const forbidden = (message = "You do not have permission to do this") =>
  new AppError(403, "forbidden", message);

export const notFound = (what = "Record") => new AppError(404, "not_found", `${what} not found`);

export const conflict = (code: string, message: string, field?: string, details?: Record<string, unknown>) =>
  new AppError(409, code, message, { field, details });

export const unprocessable = (code: string, message: string, field?: string, details?: Record<string, unknown>) =>
  new AppError(422, code, message, { field, details });
