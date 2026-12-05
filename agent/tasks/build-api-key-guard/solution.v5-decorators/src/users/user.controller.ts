import { Body, Controller, Get, Header, HttpError, Inject, Post } from "expressots-v5-decorators";
import { User, UserService } from "./user.service";

@Controller("/users")
export class UserController {
    constructor(@Inject(UserService) private readonly users: UserService) {}

    @Get()
    list(): User[] {
        return this.users.list();
    }

    @Post("/", { status: 201 })
    create(@Body() payload: { name: string; email: string }, @Header("x-api-key") key: string | null): User {
        if (!key) throw new HttpError(401, "An API key is required");
        if (key !== process.env.API_KEY) throw new HttpError(403, "The API key is not valid");
        return this.users.create(payload.name, payload.email);
    }
}
