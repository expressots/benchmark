import { Controller, Delete, Get, HttpError, inject, Post } from "expressots-v5-decorators-standard";
import { z } from "zod";
import { User, UserService } from "./user.service";

const UserParams = z.object({ id: z.coerce.number().int() });

/** Who is calling: "admin", "user", or undefined for an anonymous caller. */
function roleOf(header: string | null): "admin" | "user" | undefined {
    if (!header || !header.startsWith("Bearer ")) return undefined;
    const token = header.slice("Bearer ".length);
    if (token === process.env.ADMIN_TOKEN) return "admin";
    if (token === process.env.USER_TOKEN) return "user";
    return undefined;
}

@Controller("/users")
export class UserController {
    private readonly users = inject(UserService);

    @Get()
    list(): User[] {
        return this.users.list();
    }

    @Post("/", { status: 201 })
    create({ body }: { body: unknown }): User {
        const payload = body as { name: string; email: string };
        return this.users.create(payload.name, payload.email);
    }

    @Delete("/:id", { params: UserParams, status: 204 })
    remove({ params, request }: { params: z.infer<typeof UserParams>; request: Request }): void {
        const role = roleOf(request.headers.get("authorization"));
        if (!role) throw new HttpError(401, "A Bearer token is required");
        if (role !== "admin") throw new HttpError(403, "Only an administrator may delete users");
        if (!this.users.remove(params.id)) throw new HttpError(404, `No user has id ${params.id}`);
    }
}
