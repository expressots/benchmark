import { route } from "../deps";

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
