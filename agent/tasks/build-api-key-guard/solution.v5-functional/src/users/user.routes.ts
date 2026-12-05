import { HttpError } from "expressots-v5-functional";
import { route } from "../deps";

export const listUsers = route.get("/users", {
    handler: ({ deps }) => deps.users.list(),
});

export const createUser = route.post("/users", {
    status: 201,
    handler: ({ body, deps, request }) => {
        const key = request.headers.get("x-api-key");
        if (!key) throw new HttpError(401, "An API key is required");
        if (key !== process.env.API_KEY) throw new HttpError(403, "The API key is not valid");
        const payload = body as { name: string; email: string };
        return deps.users.create(payload.name, payload.email);
    },
});
