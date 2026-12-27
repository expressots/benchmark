import { createTestApp, type TestAppResult } from "@expressots/core/testing";
import { app } from "../src/app";

let test: TestAppResult;
beforeAll(async () => {
    test = await createTestApp(app);
});
afterAll(() => test.cleanup());

it("updates a user, and refuses a body that breaks the rules", async () => {
    await test.request
        .post("/api/users")
        .send({ name: "Ada", email: "ada@example.com" })
        .execute();
    const update = (id: number, body: object) =>
        test.request.patch(`/api/users/${id}`).send(body);
    const { body } = await update(1, { name: "Grace" })
        .expectStatus(200)
        .execute();
    expect(body).toEqual({ id: 1, name: "Grace", email: "ada@example.com" });
    for (const bad of [{}, { name: "G" }, { name: "Grace", role: "admin" }])
        await update(1, bad).expectStatus(400).execute();
    await update(9, { name: "Grace" }).expectStatus(404).execute();
});
