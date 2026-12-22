/**
 * Replaces the publication's former name (The Morning Bulletin / দ্য মর্নিং বুলেটিন)
 * with "The Times Perspective" in content stored in the database: stories,
 * information pages, reporter bios, image captions and credits, sections, tags,
 * site settings and roles. Shows what would change unless --apply is given.
 *
 *   npm run rename-brand            # dry run: counts only, changes nothing
 *   npm run rename-brand -- --apply # writes the changes and refreshes the site
 *
 * Revision history and the audit log keep their original text.
 */
import { parseArgs } from "node:util";
import type { Model } from "mongoose";
import { env } from "../config/env.js";
import { connectDb, disconnectDb } from "../lib/db.js";
import { renameInValue } from "../lib/rebrand.js";
import { webhookRevalidator } from "../lib/revalidate.js";
import { Article, Category, Media, Page, RoleModel, SiteSettings, Tag, UserProfile } from "../shared/models.js";

const { values } = parseArgs({ options: { apply: { type: "boolean", default: false } } });

/** Fields never rewritten: identities and addresses must stay exactly as stored. */
const SKIP = new Set(["_id", "__v", "firebaseUid", "email", "slug", "previousSlugs", "publicId", "url", "createdAt", "updatedAt"]);

const e = env();
if (!e.MONGODB_URI) throw new Error("MONGODB_URI is not set");
await connectDb(e.MONGODB_URI);
try {
  const models: [string, Model<never>][] = [
    ["articles", Article as unknown as Model<never>],
    ["pages", Page as unknown as Model<never>],
    ["reporters and users", UserProfile as unknown as Model<never>],
    ["media", Media as unknown as Model<never>],
    ["sections", Category as unknown as Model<never>],
    ["tags", Tag as unknown as Model<never>],
    ["site settings", SiteSettings as unknown as Model<never>],
    ["roles", RoleModel as unknown as Model<never>],
  ];
  const tags = new Set<string>();
  let total = 0;
  for (const [label, model] of models) {
    let changed = 0;
    for await (const doc of model.collection.find({})) {
      const set: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(doc)) {
        if (SKIP.has(k)) continue;
        const next = renameInValue(v);
        if (next !== undefined) set[k] = next;
      }
      if (Object.keys(set).length === 0) continue;
      changed++;
      if (values.apply) await model.collection.updateOne({ _id: doc._id }, { $set: set });
      if (label === "articles") {
        tags.add(`article:${String(doc.locale)}:${String(doc.slug)}`);
        if (doc.translationGroup) tags.add(`article-group:${String(doc.translationGroup)}`);
      }
      if (label === "reporters and users") tags.add(`byline:${String(doc._id)}`);
    }
    total += changed;
    console.log(`${label}: ${changed} ${values.apply ? "updated" : "would change"}`);
  }
  if (values.apply && total > 0) {
    // Refresh the site's cached pages in batches the revalidation endpoint accepts.
    const all = ["articles", "pages", "authors", "settings", "taxonomy", "popular", ...tags];
    for (let i = 0; i < all.length; i += 100) await webhookRevalidator(all.slice(i, i + 100));
    console.log(`Asked the site to refresh ${all.length} cached page groups.`);
  }
  if (!values.apply) console.log(total ? "Dry run only. Run again with --apply to write these changes." : "Nothing to change.");
} finally {
  await disconnectDb();
}
