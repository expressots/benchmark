import { body, controller, Get, Post } from "@expressots/adapter-express";
import { inject } from "@expressots/core";
import { CreateUserDto } from "./create-user.dto";
import { User, UserService } from "./user.service";

@controller("/users")
export class UserController {
    constructor(@inject(UserService) private readonly users: UserService) {}

    @Get("/")
    list(): User[] {
        return this.users.list();
    }

    @Post("/")
    create(@body() payload: CreateUserDto): User {
        return this.users.create(payload.name, payload.email);
    }
}
