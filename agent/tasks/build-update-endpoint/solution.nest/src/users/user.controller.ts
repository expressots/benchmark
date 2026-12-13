import { BadRequestException, Body, Controller, Get, NotFoundException, Param, ParseIntPipe, Patch, Post } from "@nestjs/common";
import { UpdateUserDto } from "./update-user.dto";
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

    @Patch(":id")
    update(@Param("id", ParseIntPipe) id: number, @Body() changes: UpdateUserDto): User {
        if (changes.name === undefined && changes.email === undefined) {
            throw new BadRequestException("name or email is required");
        }
        // ValidationPipe's transform leaves absent fields as undefined properties: copy only the ones sent.
        const user = this.users.update(id, {
            ...(changes.name !== undefined && { name: changes.name }),
            ...(changes.email !== undefined && { email: changes.email }),
        });
        if (!user) throw new NotFoundException(`No user has id ${id}`);
        return user;
    }
}
