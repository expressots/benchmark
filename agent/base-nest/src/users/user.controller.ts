import { Body, Controller, Get, Post } from "@nestjs/common";
import { User, UserService } from "./user.service";

@Controller("users")
export class UserController {
    constructor(private readonly users: UserService) {}

    @Get()
    list(): User[] {
        return this.users.list();
    }

    @Post()
    create(@Body() payload: { name: string; email: string }): User {
        return this.users.create(payload.name, payload.email);
    }
}
