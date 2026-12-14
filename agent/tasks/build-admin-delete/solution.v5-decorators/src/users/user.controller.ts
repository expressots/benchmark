import { Body, Controller, Delete, Get, Header, HttpError, Inject, Param, Post } from "expressots-v5-decorators";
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
    constructor(@Inject(UserService) private readonly users: UserService) {}

    @Get()
    list(): User[] {
        return this.users.list();
    }

    @Post("/", { status: 201 })
    create(@Body() payload: { name: string; email: string }): User {
        return this.users.create(payload.name, payload.email);
    }

    @Delete("/:id", { params: UserParams, status: 204 })
    remove(@Param("id") id: number, @Header("authorization") authorization: string | null): void {
        const role = roleOf(authorization);
        if (!role) throw new HttpError(401, "A Bearer token is required");
        if (role !== "admin") throw new HttpError(403, "Only an administrator may delete users");
        if (!this.users.remove(id)) throw new HttpError(404, `No user has id ${id}`);
    }
}
