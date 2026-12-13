import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import { userService } from "./user.service";

const requireApiKey = createMiddleware(async (c, next) => {
    const key = c.req.header("x-api-key");
    if (key === undefined) return c.json({ message: "An x-api-key header is required" }, 401);
    if (key !== process.env.API_KEY) return c.json({ message: "The API key is not valid" }, 403);
    await next();
});

export const users = new Hono();

users.get("/", (c) => c.json(userService.list()));

users.post("/", requireApiKey, async (c) => {
    const { name, email } = await c.req.json<{ name: string; email: string }>();
    return c.json(userService.create(name, email), 201);
});
