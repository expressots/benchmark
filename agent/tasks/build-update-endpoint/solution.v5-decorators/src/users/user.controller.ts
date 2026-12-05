import { Body, Controller, Get, HttpError, Inject, Param, Patch, Post } from "expressots-v5-decorators";
import { z } from "zod";
import { User, UserService } from "./user.service";

const UserParams = z.object({ id: z.coerce.number().int() });

const UpdateUser = z
    .strictObject({ name: z.string().min(2).optional(), email: z.email().optional() })
    .refine((body) => body.name !== undefined || body.email !== undefined, {
        message: "name or email is required",
    });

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

    @Patch("/:id", { params: UserParams, body: UpdateUser })
    update(@Param("id") id: number, @Body() body: z.infer<typeof UpdateUser>): User {
        const user = this.users.update(id, body);
        if (!user) throw new HttpError(404, `No user has id ${id}`);
        return user;
    }
}
