import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { z } from "zod";
import { userService } from "./user.service";

const UserParams = z.object({ id: z.coerce.number().int() });
const UpdateUser = z
    .strictObject({ name: z.string().min(2).optional(), email: z.email().optional() })
    .refine((body) => body.name !== undefined || body.email !== undefined, { message: "name or email is required" });

export const users = new Hono();

users.get("/", (c) => c.json(userService.list()));

users.post("/", async (c) => {
    const { name, email } = await c.req.json<{ name: string; email: string }>();
    return c.json(userService.create(name, email), 201);
});

users.patch("/:id", zValidator("param", UserParams), zValidator("json", UpdateUser), (c) => {
    const { id } = c.req.valid("param");
    const user = userService.update(id, c.req.valid("json"));
    if (!user) return c.json({ message: `No user has id ${id}` }, 404);
    return c.json(user);
});
