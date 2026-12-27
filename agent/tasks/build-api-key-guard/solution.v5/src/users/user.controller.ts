import {
    GET,
    POST,
    StatusCode,
    controller,
    inject,
} from "@expressots/core/next";
import { ApiKeyGuard } from "../auth/api-key.guard";
import { CreateUserUseCase } from "./create-user.usecase";
import { ListUsersUseCase } from "./list-users.usecase";
import type { CreateUserRequestDTO } from "./user.dto";
import type { User } from "./user.entity";

@controller("/users")
export class UserController {
    private readonly listUsers = inject(ListUsersUseCase);
    private readonly createUser = inject(CreateUserUseCase);

    // Open to every caller, though createApp() denies by default.
    @GET("/", { public: true })
    list(): User[] {
        return this.listUsers.execute();
    }

    @POST("/", {
        public: true,
        status: StatusCode.Created,
        guards: [ApiKeyGuard],
    })
    create({ body }: { body: unknown }): User {
        return this.createUser.execute(body as CreateUserRequestDTO);
    }
}
