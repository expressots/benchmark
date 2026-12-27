import { createTestApp, type TestAppResult } from "@expressots/core/testing";
import { app } from "../src/app";
import { env } from "../src/env";

let test: TestAppResult;
beforeAll(async () => {
    test = await createTestApp(app);
});
afterAll(() => test.cleanup());

it("lets only an administrator delete a user", async () => {
    const { body: user } = await test.request
        .post("/api/users")
        .send({ name: "Grace", email: "grace@example.com" })
        .expectStatus(201)
        .execute();
    const path = `/api/users/${user.id}`;
    await test.request.delete(path).expectStatus(401).execute();
    const remove = (token: string) => test.request.delete(path).auth(token);
    await remove(env.USER_TOKEN).expectStatus(403).execute();
    await remove(env.ADMIN_TOKEN).expectStatus(204).execute();
    await remove(env.ADMIN_TOKEN).expectStatus(404).execute();
});

it("answers the health check without a token", async () => {
    await test.request.get("/api/health").expectStatus(200).execute();
});
