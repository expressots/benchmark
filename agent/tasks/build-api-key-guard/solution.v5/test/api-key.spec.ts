import { createTestApp, type TestAppResult } from "@expressots/core/testing";
import { app } from "../src/app";
import { env } from "../src/env";

let test: TestAppResult;
beforeAll(async () => {
    test = await createTestApp(app);
});
afterAll(() => test.cleanup());

it("creates a user only with the API key", async () => {
    const create = () =>
        test.request
            .post("/api/users")
            .send({ name: "Grace", email: "grace@example.com" });
    await create().expectStatus(401).execute();
    await create().set("x-api-key", "wrong").expectStatus(403).execute();
    await create().set("x-api-key", env.API_KEY).expectStatus(201).execute();
});
