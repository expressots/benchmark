import { AppError, GET, POST, StatusCode, controller, inject } from "@expressots/core/next";
import { User, UserService } from "./user.service";

@controller("/users")
export class UserController {
    private readonly users = inject(UserService);

    @GET("/")
    list(): User[] {
        return this.users.list();
    }

    @POST("/", { status: StatusCode.Created })
    create({ body, headers }: { body: unknown; headers: Record<string, string> }): User {
        const key = headers["x-api-key"];
        if (!key) throw new AppError("An API key is required", StatusCode.Unauthorized);
        if (key !== process.env.API_KEY) throw new AppError("The API key is not valid", StatusCode.Forbidden);
        const payload = body as { name: string; email: string };
        return this.users.create(payload.name, payload.email);
    }
}
