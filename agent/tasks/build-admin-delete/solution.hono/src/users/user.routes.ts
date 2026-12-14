import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import { userService } from "./user.service";

/** Who is calling: "admin", "user", or undefined for an anonymous caller. */
function roleOf(header: string | undefined): "admin" | "user" | undefined {
    if (!header || !header.startsWith("Bearer ")) return undefined;
    const token = header.slice("Bearer ".length);
    if (token === process.env.ADMIN_TOKEN) return "admin";
    if (token === process.env.USER_TOKEN) return "user";
    return undefined;
}

const requireAdmin = createMiddleware(async (c, next) => {
    const role = roleOf(c.req.header("authorization"));
    if (!role) return c.json({ message: "A Bearer token is required" }, 401);
    if (role !== "admin") return c.json({ message: "Only an administrator may delete users" }, 403);
    await next();
});

export const users = new Hono();

users.get("/", (c) => c.json(userService.list()));

users.post("/", async (c) => {
    const { name, email } = await c.req.json<{ name: string; email: string }>();
    return c.json(userService.create(name, email), 201);
});

users.delete("/:id", requireAdmin, (c) => {
    const id = c.req.param("id");
    if (!userService.remove(Number(id))) return c.json({ message: `No user has id ${id}` }, 404);
    return c.body(null, 204);
});
