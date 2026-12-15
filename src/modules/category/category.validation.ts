import { z } from "zod";
import { localeSchema, objectId } from "../../lib/http.js";
import { slugify, SLUG_PATTERN } from "../../lib/text.js";

export const slugInput = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .transform((s) => slugify(s))
  .refine((s) => SLUG_PATTERN.test(s), "invalid slug");

const localizedRequired = (max: number) => z.object({ bn: z.string().trim().min(1).max(max), en: z.string().trim().min(1).max(max) }).strict();
export const localizedOptional = (max: number) =>
  z.object({ bn: z.string().trim().max(max).optional(), en: z.string().trim().max(max).optional() }).strict();

/** An empty web address means "make it from the name". */
const optionalSlug = z.union([z.literal(""), slugInput]).optional();

export const categorySchema = z
  .object({
    name: localizedRequired(80),
    slug: z.object({ bn: optionalSlug, en: optionalSlug }).strict().optional(),
    description: localizedOptional(400).optional(),
    parent: objectId.nullable().optional(),
    order: z.number().int().min(0).max(1000).optional(),
    isActive: z.boolean().optional(),
    showInMenu: z.boolean().optional(),
    logoUrl: z.union([z.literal(""), z.url({ protocol: /^https$/ }).max(500)]).optional(),
    sidebarPromo: z.boolean().optional(),
  })
  .strict();
export const categoryUpdateSchema = categorySchema.partial().strict();
export type CategoryInput = z.infer<typeof categorySchema>;
export type CategoryUpdateInput = z.infer<typeof categoryUpdateSchema>;

export const localeQuery = z.object({ locale: localeSchema });
export const idParams = z.object({ id: objectId });
/** Sections in their new order; all must share the same parent. */
export const reorderSchema = z.object({ ids: z.array(objectId).min(1).max(100) }).strict();
export const deleteQuery = z.object({ moveTo: objectId.optional() });
export const slugParam = z.string().trim().min(1).max(160).transform((s) => s.normalize("NFC"));
