import { GET, POST, StatusCode, controller, inject } from "@expressots/core/next";
import { User, UserService } from "./user.service";

@controller("/users")
export class UserController {
    private readonly users = inject(UserService);

    @GET("/")
    list(): User[] {
        return this.users.list();
    }

    @POST("/", { status: StatusCode.Created })
    create({ body }: { body: unknown }): User {
        const payload = body as { name: string; email: string };
        return this.users.create(payload.name, payload.email);
    }
}
