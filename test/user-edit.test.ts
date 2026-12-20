import request from "supertest";
import { describe, expect, it } from "vitest";
import { UserProfile } from "../src/shared/models.js";
import { staff, useTestApp } from "./helpers.js";

const USERS = "/api/v1/admin/users";

describe("newsroom user list and editing", () => {
  const ctx = useTestApp();

  it("lists readers and staff separately", async () => {
    const admin = await staff("admin");
    const reporter = await staff("author");
    const reader = await UserProfile.create({ firebaseUid: "reader-uid", email: "reader@example.test", role: "reader" });

    const staffIds = (await request(ctx.app).get(`${USERS}?kind=staff`).set(admin.auth)).body.data.map((u: { id: string }) => u.id);
    expect(staffIds).toContain(String(reporter.profile._id));
    expect(staffIds).not.toContain(String(reader._id));

    const readerIds = (await request(ctx.app).get(`${USERS}?kind=readers`).set(admin.auth)).body.data.map((u: { id: string }) => u.id);
    expect(readerIds).toEqual([String(reader._id)]);

    expect((await request(ctx.app).get(`${USERS}?kind=readers&role=author`).set(admin.auth)).body.data).toEqual([]);
  });

  it("changes a staff member's name and email, in Firebase too", async () => {
    const admin = await staff("admin");
    const reporter = await staff("author");
    const res = await request(ctx.app)
      .patch(`${USERS}/${reporter.profile._id}`)
      .set(admin.auth)
      .send({ displayName: "Karim Uddin", email: "Karim@Example.test", role: "editor" });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ displayName: "Karim Uddin", email: "karim@example.test", role: "editor" });
    expect(ctx.identity.updated).toContainEqual({ uid: reporter.profile.firebaseUid, email: "karim@example.test", displayName: "Karim Uddin" });
  });

  it("refuses an email another account already uses", async () => {
    const admin = await staff("admin");
    const reporter = await staff("author");
    const res = await request(ctx.app).patch(`${USERS}/${reporter.profile._id}`).set(admin.auth).send({ email: admin.profile.email });
    expect(res.status).toBe(409);
    expect((await UserProfile.findById(reporter.profile._id).lean())!.email).toBe(reporter.profile.email);
  });

  it("does not let a sub-admin change an admin's email", async () => {
    const admin = await staff("admin");
    const sub = await staff("sub_admin");
    expect((await request(ctx.app).patch(`${USERS}/${admin.profile._id}`).set(sub.auth).send({ email: "new@example.test" })).status).toBe(403);
  });
});
