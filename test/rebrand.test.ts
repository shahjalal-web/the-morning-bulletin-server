import { describe, expect, it } from "vitest";
import { Types } from "mongoose";
import { renameInValue } from "../src/lib/rebrand.js";

describe("renaming the publication in stored content", () => {
  it("replaces the old name in both languages, with Bangla suffixes, inside nested values", () => {
    const id = new Types.ObjectId();
    const when = new Date();
    const out = renameInValue({
      bn: "দ্য মর্নিং বুলেটিনের নিজস্ব প্রতিবেদক",
      en: "Staff reporter of The Morning Bulletin",
      list: ["The Morning Bulletin illustration", "unchanged"],
      ref: id,
      at: when,
    }) as Record<string, unknown>;
    expect(out).toEqual({
      bn: "দ্য টাইমস পারস্পেক্টিভের নিজস্ব প্রতিবেদক",
      en: "Staff reporter of The Times Perspective",
      list: ["The Times Perspective illustration", "unchanged"],
      ref: id,
      at: when,
    });
    expect(out.ref).toBe(id);
  });

  it("reports no change when the old name is absent", () => {
    expect(renameInValue({ en: "Nothing here", n: 3 })).toBeUndefined();
    expect(renameInValue("plain")).toBeUndefined();
  });
});
