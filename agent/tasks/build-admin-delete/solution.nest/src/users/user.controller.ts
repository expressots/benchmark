import { Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, ParseIntPipe, Post, UseGuards } from "@nestjs/common";
import { AdminGuard } from "./admin.guard";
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

    @Delete(":id")
    @HttpCode(204)
    @UseGuards(AdminGuard)
    remove(@Param("id", ParseIntPipe) id: number): void {
        if (!this.users.remove(id)) throw new NotFoundException(`No user has id ${id}`);
    }
}
