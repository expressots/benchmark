import { Body, Controller, Get, Post, UseGuards } from "@nestjs/common";
import { ApiKeyGuard } from "./api-key.guard";
import { User, UserService } from "./user.service";

@Controller("users")
export class UserController {
    constructor(private readonly users: UserService) {}

    @Get()
    list(): User[] {
        return this.users.list();
    }

    @Post()
    @UseGuards(ApiKeyGuard)
    create(@Body() payload: { name: string; email: string }): User {
        return this.users.create(payload.name, payload.email);
    }
}
