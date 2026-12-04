import { body, controller, Get, Http, param, Patch, Post, response } from "@expressots/adapter-express";
import { inject } from "@expressots/core";
import type { Response } from "express";
import { User, UserService } from "./user.service";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** What is wrong with an update body, field by field. Empty when nothing is. */
function problemsOf(payload: unknown): string[] {
    if (typeof payload !== "object" || payload === null || Array.isArray(payload)) return ["body"];
    const fields = payload as Record<string, unknown>;
    const problems = Object.keys(fields).filter((key) => key !== "name" && key !== "email");
    if (!("name" in fields) && !("email" in fields)) problems.push("name or email");
    if ("name" in fields && (typeof fields.name !== "string" || fields.name.length < 2)) problems.push("name");
    if ("email" in fields && (typeof fields.email !== "string" || !EMAIL.test(fields.email))) problems.push("email");
    return problems;
}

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

    @Patch("/:id")
    @Http(200)
    update(@param("id") id: string, @body() payload: unknown, @response() res: Response): User | Response {
        const problems = problemsOf(payload);
        if (problems.length > 0) {
            return res.status(400).json({ message: "Invalid body", fields: problems });
        }
        const user = this.users.update(Number(id), payload as Partial<Pick<User, "name" | "email">>);
        if (!user) {
            return res.status(404).json({ message: `No user has id ${id}` });
        }
        return user;
    }
}
