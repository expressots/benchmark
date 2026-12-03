import { body, controller, Get, Post, response } from "@expressots/adapter-express";
import { inject } from "@expressots/core";
import { plainToInstance } from "class-transformer";
import { validateSync } from "class-validator";
import type { Response } from "express";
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
    create(@body() payload: CreateUserDto, @response() res: Response): User | Response {
        const errors = validateSync(plainToInstance(CreateUserDto, payload ?? {}));
        if (errors.length > 0) {
            return res.status(400).json({
                message: "Validation failed",
                fields: errors.map((error) => error.property),
            });
        }
        return this.users.create(payload.name, payload.email);
    }
}
