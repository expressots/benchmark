import { body, controller, Get, Post, request, response } from "@expressots/adapter-express";
import { inject } from "@expressots/core";
import type { Request, Response } from "express";
import { User, UserService } from "./user.service";

@controller("/users")
export class UserController {
    constructor(@inject(UserService) private readonly users: UserService) {}

    @Get("/")
    list(): User[] {
        return this.users.list();
    }

    @Post("/")
    create(
        @body() payload: { name: string; email: string },
        @request() req: Request,
        @response() res: Response,
    ): User | Response {
        const key = req.header("x-api-key");
        if (!key) {
            return res.status(401).json({ message: "An API key is required" });
        }
        if (key !== process.env.API_KEY) {
            return res.status(403).json({ message: "The API key is not valid" });
        }
        return this.users.create(payload.name, payload.email);
    }
}
