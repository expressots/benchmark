import { HttpError } from "expressots-v5-functional";
import { z } from "zod";
import { route } from "../deps";

const UserParams = z.object({ id: z.coerce.number().int() });

/** Who is calling: "admin", "user", or undefined for an anonymous caller. */
function roleOf(header: string | null): "admin" | "user" | undefined {
    if (!header || !header.startsWith("Bearer ")) return undefined;
    const token = header.slice("Bearer ".length);
    if (token === process.env.ADMIN_TOKEN) return "admin";
    if (token === process.env.USER_TOKEN) return "user";
    return undefined;
}

export const listUsers = route.get("/users", {
    handler: ({ deps }) => deps.users.list(),
});

export const createUser = route.post("/users", {
    status: 201,
    handler: ({ body, deps }) => {
        const payload = body as { name: string; email: string };
        return deps.users.create(payload.name, payload.email);
    },
});

export const removeUser = route.delete("/users/:id", {
    params: UserParams,
    status: 204,
    handler: ({ params, deps, request }) => {
        const role = roleOf(request.headers.get("authorization"));
        if (!role) throw new HttpError(401, "A Bearer token is required");
        if (role !== "admin") throw new HttpError(403, "Only an administrator may delete users");
        if (!deps.users.remove(params.id)) throw new HttpError(404, `No user has id ${params.id}`);
    },
});

export const health = route.get("/health", {
    handler: () => ({ status: "ok" }),
});
