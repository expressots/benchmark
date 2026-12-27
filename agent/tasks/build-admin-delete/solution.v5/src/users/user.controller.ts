import {
    DELETE,
    GET,
    POST,
    StatusCode,
    controller,
    inject,
} from "@expressots/core/next";
import { Roles } from "../auth/roles";
import { CreateUserUseCase } from "./create-user.usecase";
import { DeleteUserUseCase } from "./delete-user.usecase";
import { ListUsersUseCase } from "./list-users.usecase";
import {
    UserParamsSchema,
    type CreateUserRequestDTO,
    type UserParamsDTO,
} from "./user.dto";
import type { User } from "./user.entity";

@controller("/users")
export class UserController {
    private readonly listUsers = inject(ListUsersUseCase);
    private readonly createUser = inject(CreateUserUseCase);
    private readonly deleteUser = inject(DeleteUserUseCase);

    // Open to every caller, though createApp() denies by default.
    @GET("/", { public: true })
    list(): User[] {
        return this.listUsers.execute();
    }

    @POST("/", { public: true, status: StatusCode.Created })
    create({ body }: { body: unknown }): User {
        return this.createUser.execute(body as CreateUserRequestDTO);
    }

    @DELETE("/:id", {
        params: UserParamsSchema,
        guards: [Roles.require("admin")],
    })
    remove({ params }: { params: UserParamsDTO }): void {
        this.deleteUser.execute(params.id);
    }
}
