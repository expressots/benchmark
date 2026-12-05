import { describe, expect, it } from "@jest/globals";
import { app } from "../src/app";

describe("users", () => {
    it("lists users", async () => {
        const response = await app.handler(new Request("http://localhost/api/users"));

        expect(response.status).toBe(200);
        expect(Array.isArray(await response.json())).toBe(true);
    });
});
