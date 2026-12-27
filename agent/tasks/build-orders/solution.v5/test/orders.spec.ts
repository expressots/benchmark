import { createTestApp, type TestAppResult } from "@expressots/core/testing";
import { app } from "../src/app";

let test: TestAppResult;
beforeAll(async () => {
    test = await createTestApp(app);
});
afterAll(() => test.cleanup());

it("takes an order of a known user, and lists the newest first", async () => {
    const order = (userId: number, quantity: number) =>
        test.request
            .post("/api/orders")
            .send({ userId, items: [{ sku: "pen", quantity }] });
    await order(1, 2).expectStatus(422).execute();
    await test.request
        .post("/api/users")
        .send({ name: "Grace", email: "grace@example.com" })
        .execute();
    await order(1, 0).expectStatus(400).execute();
    await order(1, 2).expectStatus(201).expectBody({ itemCount: 2 }).execute();
    await order(1, 3).expectStatus(201).execute();

    const { body } = await test.request.get("/api/orders?userId=1").execute();
    expect(body.map(({ id }: { id: number }) => id)).toEqual([2, 1]);
    await test.request.get("/api/orders/1").expectStatus(200).execute();
    await test.request.get("/api/orders/9").expectStatus(404).execute();
});
