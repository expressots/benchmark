import { HttpError } from "expressots-v5-functional";
import { z } from "zod";
import { route } from "../deps";

const UserParams = z.object({ id: z.coerce.number().int() });

const UpdateUser = z
    .strictObject({ name: z.string().min(2).optional(), email: z.email().optional() })
    .refine((body) => body.name !== undefined || body.email !== undefined, {
        message: "name or email is required",
    });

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

export const updateUser = route.patch("/users/:id", {
    params: UserParams,
    body: UpdateUser,
    handler: ({ params, body, deps }) => {
        const user = deps.users.update(params.id, body);
        if (!user) throw new HttpError(404, `No user has id ${params.id}`);
        return user;
    },
});
