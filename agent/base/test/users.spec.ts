import { createTestApp, TestAppResult } from "@expressots/core";
import { afterAll, beforeAll, describe, expect, it } from "@jest/globals";
import { App } from "../src/app";

describe("users", () => {
    let testApp: TestAppResult;

    beforeAll(async () => {
        testApp = await createTestApp(App, {
            env: { NODE_ENV: "test" },
            autoCleanup: false,
        });
    });

    afterAll(async () => {
        await testApp.cleanup();
    });

    it("lists users", async () => {
        const response = await testApp.request
            .get("/api/users")
            .expectStatus(200)
            .execute();

        expect(Array.isArray(response.body)).toBe(true);
    });
});
