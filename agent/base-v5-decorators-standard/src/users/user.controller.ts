import { Controller, Get, inject, Post } from "expressots-v5-decorators-standard";
import { User, UserService } from "./user.service";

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
}
