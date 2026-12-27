import { createTestApp, type TestAppResult } from "@expressots/core/testing";
import { app } from "../src/app";

describe("users", () => {
    let test: TestAppResult;
    beforeAll(async () => {
        test = await createTestApp(app);
    });
    afterAll(() => test.cleanup());

    it("lists users", async () => {
        const response = await test.request
            .get("/api/users")
            .expectStatus(200)
            .execute();

        expect(Array.isArray(response.body)).toBe(true);
    });
});
