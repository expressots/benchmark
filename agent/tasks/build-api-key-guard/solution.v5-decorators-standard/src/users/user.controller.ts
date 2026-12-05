import { Controller, Get, HttpError, inject, Post } from "expressots-v5-decorators-standard";
import { User, UserService } from "./user.service";

@Controller("/users")
export class UserController {
    private readonly users = inject(UserService);

    @Get()
    list(): User[] {
        return this.users.list();
    }

    @Post("/", { status: 201 })
    create({ body, request }: { body: unknown; request: Request }): User {
        const key = request.headers.get("x-api-key");
        if (!key) throw new HttpError(401, "An API key is required");
        if (key !== process.env.API_KEY) throw new HttpError(403, "The API key is not valid");
        const payload = body as { name: string; email: string };
        return this.users.create(payload.name, payload.email);
    }
}
