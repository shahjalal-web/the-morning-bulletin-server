import { z } from "zod";
import { localeSchema, objectId, paginationSchema } from "../../lib/http.js";
import { slugify, SLUG_PATTERN } from "../../lib/text.js";
import { roleKey } from "../role/role.validation.js";

const localizedText = (max: number) =>
  z.object({ bn: z.string().trim().max(max).optional(), en: z.string().trim().max(max).optional() }).strict();

/** Social networks a byline may link to, with the web addresses each one may use. */
export const SOCIAL_HOSTS = {
  facebook: ["facebook.com", "fb.com"],
  x: ["x.com", "twitter.com"],
  instagram: ["instagram.com"],
  linkedin: ["linkedin.com"],
  youtube: ["youtube.com", "youtu.be"],
  website: null,
} as const;
export type SocialKey = keyof typeof SOCIAL_HOSTS;

const socialLink = (hosts: readonly string[] | null) =>
  z.union([
    z.literal(""),
    z
      .url({ protocol: /^https$/ })
      .max(300)
      .refine((u) => {
        if (!hosts) return true;
        const host = new URL(u).hostname.toLowerCase();
        return hosts.some((h) => host === h || host.endsWith(`.${h}`));
      }, "This link is not for that network"),
  ]);

const socialSchema = z
  .object(Object.fromEntries(Object.entries(SOCIAL_HOSTS).map(([k, hosts]) => [k, socialLink(hosts).optional()])) as Record<SocialKey, z.ZodOptional<ReturnType<typeof socialLink>>>)
  .strict();

export const authorProfileSchema = z
  .object({
    isPublic: z.boolean().optional(),
    slug: z
      .string()
      .trim()
      .max(80)
      .transform((s) => slugify(s))
      .refine((s) => SLUG_PATTERN.test(s), "invalid slug")
      .optional(),
    name: localizedText(120).optional(),
    bio: localizedText(600).optional(),
    avatarUrl: z.union([z.literal(""), z.url({ protocol: /^https$/ })]).optional(),
    social: socialSchema.optional(),
  })
  .strict();
export type AuthorProfileInput = z.infer<typeof authorProfileSchema>;

export const listUsersQuery = paginationSchema.extend({
  q: z.string().trim().max(100).optional(),
  role: roleKey.optional(),
  /** Readers are plain site accounts; staff are everyone holding any other role. */
  kind: z.enum(["staff", "readers"]).optional(),
});

export const updateUserSchema = z
  .object({
    displayName: z.string().trim().min(1).max(120).optional(),
    email: z.email().max(254).transform((v) => v.toLowerCase()).optional(),
    role: roleKey.optional(),
    canPublish: z.boolean().optional(),
    disabled: z.boolean().optional(),
    author: authorProfileSchema.optional(),
  })
  .strict();
export type UpdateUserInput = z.infer<typeof updateUserSchema>;

export const inviteUserSchema = z
  .object({
    email: z.email().max(254).transform((v) => v.toLowerCase()),
    role: roleKey,
    displayName: z.string().trim().min(1).max(120).optional(),
    /** Byline details (photo, bio, social links) can be filled in while adding a reporter. */
    author: authorProfileSchema.optional(),
  })
  .strict();
export type InviteUserInput = z.infer<typeof inviteUserSchema>;

export const preferencesSchema = z
  .object({
    theme: z.enum(["system", "light", "dark"]).optional(),
    textSize: z.enum(["sm", "md", "lg", "xl"]).optional(),
    locale: localeSchema.optional(),
  })
  .strict();

export const followsSchema = z
  .object({
    categories: z.array(objectId).max(50).default([]),
    tags: z.array(objectId).max(100).default([]),
  })
  .strict();

export const deleteAccountSchema = z.object({ confirm: z.literal("DELETE") }).strict();

export const localeQuery = z.object({ locale: localeSchema });
export const feedQuery = paginationSchema.extend({ locale: localeSchema });
export const idParams = z.object({ id: objectId });
export const slugParam = z.string().trim().min(1).max(160).transform((s) => s.normalize("NFC"));
