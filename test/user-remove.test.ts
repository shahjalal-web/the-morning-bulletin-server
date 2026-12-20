import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { seedDatabase } from "../src/seed/run.js";
import { Article, UserProfile } from "../src/shared/models.js";
import { staff, useTestApp } from "./helpers.js";

const USERS = "/api/v1/admin/users";

describe("removing a newsroom member", () => {
  const ctx = useTestApp();
  beforeEach(async () => {
    await seedDatabase();
  });

  it("takes them off every byline, list and author page, and blocks their sign-in", async () => {
    const admin = await staff("admin");
    const reporter = await staff("author", undefined, {
      author: { isPublic: true, slug: "rahim", name: { bn: "রহিম", en: "Rahim" }, avatarUrl: "https://example.test/rahim.jpg" },
    });
    const story = await Article.findOne({ locale: "en", status: "published" });
    await Article.updateOne({ _id: story!._id }, { authors: [reporter.profile._id] });

    const before = await request(ctx.app).get(`/api/v1/articles/by-slug/${story!.slug}?locale=en`);
    expect(before.body.data.authors).toEqual([{ id: String(reporter.profile._id), name: "Rahim", slug: "rahim", avatarUrl: "https://example.test/rahim.jpg", social: {} }]);
    expect((await request(ctx.app).get("/api/v1/authors/rahim?locale=en")).status).toBe(200);

    expect((await request(ctx.app).delete(`${USERS}/${reporter.profile._id}`).set(reporter.auth)).status).toBe(403);
    expect((await request(ctx.app).delete(`${USERS}/${reporter.profile._id}`).set(admin.auth)).status).toBe(204);
    expect(ctx.revalidated.flat()).toContain(`byline:${String(reporter.profile._id)}`);

    const after = await request(ctx.app).get(`/api/v1/articles/by-slug/${story!.slug}?locale=en`);
    expect(after.body.data.authors).toEqual([]);
    expect((await request(ctx.app).get("/api/v1/authors/rahim?locale=en")).status).toBe(404);
    const list = await request(ctx.app).get(USERS).set(admin.auth);
    expect(list.body.data.some((u: { id: string }) => u.id === String(reporter.profile._id))).toBe(false);
    const staffList = await request(ctx.app).get(`${USERS}/staff`).set(admin.auth);
    expect(staffList.body.data.some((u: { id: string }) => u.id === String(reporter.profile._id))).toBe(false);
    expect((await request(ctx.app).get("/api/v1/admin/articles").set(reporter.auth)).status).toBe(403);

    // Removing twice is a not-found, not a second change.
    expect((await request(ctx.app).delete(`${USERS}/${reporter.profile._id}`).set(admin.auth)).status).toBe(404);
  });

  it("never removes the caller or the last admin, and a sub-admin cannot remove an admin", async () => {
    const admin = await staff("admin");
    const sub = await staff("sub_admin");
    expect((await request(ctx.app).delete(`${USERS}/${admin.profile._id}`).set(admin.auth)).status).toBe(409);
    expect((await request(ctx.app).delete(`${USERS}/${admin.profile._id}`).set(sub.auth)).status).toBe(403);
    expect((await UserProfile.findById(admin.profile._id).lean())!.removedAt).toBeUndefined();
  });

  it("brings a removed person back fresh when they are invited again", async () => {
    const admin = await staff("admin");
    const reporter = await staff("author");
    await request(ctx.app).delete(`${USERS}/${reporter.profile._id}`).set(admin.auth).expect(204);
    ctx.identity.known.set(reporter.profile.email!, reporter.profile.firebaseUid);
    const res = await request(ctx.app).post(`${USERS}/invite`).set(admin.auth).send({ email: reporter.profile.email, role: "author" });
    expect(res.status).toBe(201);
    const back = await UserProfile.findById(reporter.profile._id).lean();
    expect(back).toMatchObject({ disabled: false, role: "author" });
    expect(back!.removedAt).toBeUndefined();
  });

  it("keeps a reporter's social links, only for the right network, and shows them on bylines", async () => {
    const admin = await staff("admin");
    const reporter = await staff("author", undefined, { author: { isPublic: true, slug: "karim", name: { en: "Karim" } } });
    const url = `${USERS}/${reporter.profile._id}`;
    const wrong = await request(ctx.app).patch(url).set(admin.auth).send({ author: { social: { facebook: "https://evil.example/karim" } } });
    expect(wrong.status).toBe(422);
    expect((await request(ctx.app).patch(url).set(admin.auth).send({ author: { social: { x: "http://x.com/karim" } } })).status).toBe(422);
    const ok = await request(ctx.app)
      .patch(url)
      .set(admin.auth)
      .send({ author: { social: { facebook: "https://www.facebook.com/karim", x: "https://x.com/karim", website: "https://karim.example" } } });
    expect(ok.status).toBe(200);
    expect(ctx.revalidated.flat()).toContain(`byline:${String(reporter.profile._id)}`);
    const story = await Article.findOne({ locale: "en", status: "published" });
    await Article.updateOne({ _id: story!._id }, { authors: [reporter.profile._id] });
    const res = await request(ctx.app).get(`/api/v1/articles/by-slug/${story!.slug}?locale=en`);
    expect(res.body.data.authors[0].social).toEqual({ facebook: "https://www.facebook.com/karim", x: "https://x.com/karim", website: "https://karim.example" });
    // Clearing a link removes it.
    await request(ctx.app).patch(url).set(admin.auth).send({ author: { social: { x: "" } } }).expect(200);
    const page = await request(ctx.app).get("/api/v1/authors/karim?locale=en");
    expect(page.body.data.social).toEqual({ facebook: "https://www.facebook.com/karim", website: "https://karim.example" });
  });

  it("takes the byline details (photo, bio, links) while adding a reporter", async () => {
    const admin = await staff("admin");
    const res = await request(ctx.app)
      .post(`${USERS}/invite`)
      .set(admin.auth)
      .send({
        email: "new.reporter@example.test",
        role: "author",
        displayName: "Nadia",
        author: {
          isPublic: true,
          slug: "nadia",
          name: { bn: "নাদিয়া", en: "Nadia" },
          bio: { en: "Covers health." },
          avatarUrl: "https://res.cloudinary.com/demo/image/upload/nadia.jpg",
          social: { facebook: "https://www.facebook.com/nadia" },
        },
      });
    expect(res.status).toBe(201);
    const page = await request(ctx.app).get("/api/v1/authors/nadia?locale=en");
    expect(page.body.data).toMatchObject({
      name: "Nadia",
      bio: "Covers health.",
      avatarUrl: "https://res.cloudinary.com/demo/image/upload/nadia.jpg",
      social: { facebook: "https://www.facebook.com/nadia" },
    });
    const bad = await request(ctx.app).post(`${USERS}/invite`).set(admin.auth).send({ email: "x@example.test", role: "author", author: { social: { x: "https://evil.example" } } });
    expect(bad.status).toBe(422);
  });
});
