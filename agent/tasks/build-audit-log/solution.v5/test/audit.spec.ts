import { createTestApp, type TestAppResult } from "@expressots/core/testing";
import { app } from "../src/app";

let test: TestAppResult;
beforeAll(async () => {
    test = await createTestApp(app);
});
afterAll(() => test.cleanup());

it("records each new user, oldest first", async () => {
    for (const name of ["Grace", "Linus"])
        await test.request
            .post("/api/users")
            .send({ name, email: "someone@example.com" })
            .expectStatus(201)
            .execute();
    const { body } = await test.request.get("/api/audit").execute();
    expect(body).toEqual({
        entries: [
            { action: "user.created", userId: 1 },
            { action: "user.created", userId: 2 },
        ],
    });
});
