import { body, controller, Get, Post } from "@expressots/adapter-express";
import { inject } from "@expressots/core";
import { User, UserService } from "./user.service";

@controller("/users")
export class UserController {
    constructor(@inject(UserService) private readonly users: UserService) {}

    @Get("/")
    list(): User[] {
        return this.users.list();
    }

    @Post("/")
    create(@body() payload: { name: string; email: string }): User {
        return this.users.create(payload.name, payload.email);
    }
}
