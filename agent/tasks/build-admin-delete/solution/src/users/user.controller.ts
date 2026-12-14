import { body, controller, Delete, Get, param, Post, request, response } from "@expressots/adapter-express";
import { inject } from "@expressots/core";
import type { Request, Response } from "express";
import { roleOf } from "./caller";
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

    @Delete("/:id")
    remove(@param("id") id: string, @request() req: Request, @response() res: Response): Response {
        const role = roleOf(req.header("authorization"));
        if (!role) return res.status(401).json({ message: "A Bearer token is required" });
        if (role !== "admin") return res.status(403).json({ message: "Only an administrator may delete users" });
        if (!this.users.remove(Number(id))) return res.status(404).json({ message: `No user has id ${id}` });
        return res.status(204).end();
    }
}
