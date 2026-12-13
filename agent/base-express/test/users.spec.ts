import { afterAll, beforeAll, describe, expect, it } from "@jest/globals";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { app } from "../src/app";

let server: Server;
let base: string;

beforeAll(async () => {
    server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => {
    server.close();
});

describe("users", () => {
    it("lists users", async () => {
        const response = await fetch(`${base}/api/users`);

        expect(response.status).toBe(200);
        expect(Array.isArray(await response.json())).toBe(true);
    });
});
