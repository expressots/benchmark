import {
    GET,
    POST,
    StatusCode,
    controller,
    inject,
} from "@expressots/core/next";
import { CreateUserUseCase } from "./create-user.usecase";
import type { CreateUserRequestDTO } from "./user.dto";
import { UserRepository, type User } from "./user.repository";

@controller("/users")
export class UserController {
    private readonly users = inject(UserRepository);
    private readonly createUser = inject(CreateUserUseCase);

    // Open to every caller, though createApp() denies by default.
    @GET("/", { public: true })
    list(): User[] {
        return this.users.list();
    }

    @POST("/", { public: true, status: StatusCode.Created })
    create({ body }: { body: unknown }): User {
        return this.createUser.execute(body as CreateUserRequestDTO);
    }
}
