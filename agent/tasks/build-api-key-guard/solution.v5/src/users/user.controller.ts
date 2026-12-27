import {
    GET,
    POST,
    StatusCode,
    controller,
    inject,
} from "@expressots/core/next";
import { ApiKeyGuard } from "../auth/api-key.guard";
import type { CreateUserRequestDTO } from "./user.dto";
import { UserRepository, type User } from "./user.repository";

@controller("/users")
export class UserController {
    private readonly users = inject(UserRepository);

    // Open to every caller, though createApp() denies by default.
    @GET("/", { public: true })
    list(): User[] {
        return this.users.list();
    }

    @POST("/", {
        public: true,
        status: StatusCode.Created,
        guards: [ApiKeyGuard],
    })
    create({ body }: { body: unknown }): User {
        const { name, email } = body as CreateUserRequestDTO;
        return this.users.add({ name, email });
    }
}
