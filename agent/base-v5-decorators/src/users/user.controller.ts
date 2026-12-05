import { Body, Controller, Get, Inject, Post } from "expressots-v5-decorators";
import { User, UserService } from "./user.service";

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
}
