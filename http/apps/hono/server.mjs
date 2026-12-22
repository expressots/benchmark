import { serve } from "@hono/node-server";
import { Hono } from "hono";

const ADA = { name: "Ada" };
const app = new Hono();

/**
 * The caller, from `Authorization: Bearer <token>`. The same check as in the
 * other servers, and not Hono's own `bearerAuth`: that one hashes both tokens
 * or tests the header with a regular expression, and Hono would be measured
 * doing work the others do not.
 */
async function requireCaller(c, next) {
    const header = c.req.header("authorization") ?? "";
    if (!header.startsWith("Bearer ") || header.slice("Bearer ".length) !== process.env.BENCH_TOKEN) {
        return c.json({ message: "A Bearer token is required" }, 401, { "WWW-Authenticate": "Bearer" });
    }
    c.set("caller", ADA);
    await next();
}

app.get("/hello", (c) => c.json({ message: "Hello, world" }));

app.get("/me", requireCaller, (c) => c.json({ message: `Hello, ${c.get("caller").name}` }));

serve({ fetch: app.fetch, port: Number(process.env.PORT), hostname: "127.0.0.1" });
