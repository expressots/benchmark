import { Hono } from "hono";
import { userService } from "./user.service";

export const users = new Hono();

users.get("/", (c) => c.json(userService.list()));

users.post("/", async (c) => {
    const { name, email } = await c.req.json<{ name: string; email: string }>();
    return c.json(userService.create(name, email), 201);
});
