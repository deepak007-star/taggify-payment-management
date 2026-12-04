import { z } from "zod";
import { isIsoDate } from "../dates";
import { isMoneyString, toPaise } from "../money";

/** Decimal string with up to two decimals, e.g. "50000.00". Positive only. */
export const moneySchema = z
  .string()
  .trim()
  .refine((v) => isMoneyString(v), "Enter an amount such as 50000 or 50000.00")
  .refine((v) => toPaise(v) > 0, "Amount must be greater than zero")
  .transform((v) => {
    const paise = toPaise(v);
    return `${Math.floor(paise / 100)}.${String(paise % 100).padStart(2, "0")}`;
  });

/** ISO calendar date "YYYY-MM-DD". */
export const isoDateSchema = z
  .string()
  .trim()
  .refine(isIsoDate, "Enter a valid date");

export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Must be ${max} characters or fewer`)
    .optional()
    .or(z.literal("").transform(() => undefined));

export const requiredText = (max: number, message = "This field is required") =>
  z.string().trim().min(1, message).max(max, `Must be ${max} characters or fewer`);

export const optionalUrl = z
  .string()
  .trim()
  .max(2048)
  .refine((v) => v === "" || /^https?:\/\/\S+$/i.test(v), "Enter a full URL starting with http:// or https://")
  .optional()
  .transform((v) => (v === "" ? undefined : v));

export const reasonSchema = requiredText(500, "A reason is required");

export const uuidSchema = z.string().uuid();

/** Shared list query parameters. */
export const listQuerySchema = z.object({
  q: z.string().trim().max(200).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
  sort: z.string().trim().max(50).optional(),
  dir: z.enum(["asc", "desc"]).default("desc"),
});
export type ListQuery = z.infer<typeof listQuerySchema>;

export type Paginated<T> = {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
};
