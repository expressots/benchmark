import {
    GET,
    PATCH,
    POST,
    StatusCode,
    controller,
    inject,
} from "@expressots/core/next";
import { CreateUserUseCase } from "./create-user.usecase";
import { ListUsersUseCase } from "./list-users.usecase";
import { UpdateUserUseCase } from "./update-user.usecase";
import {
    UpdateUserRequestSchema,
    UserParamsSchema,
    type CreateUserRequestDTO,
    type UpdateUserRequestDTO,
    type UserParamsDTO,
} from "./user.dto";
import type { User } from "./user.entity";

@controller("/users")
export class UserController {
    private readonly listUsers = inject(ListUsersUseCase);
    private readonly createUser = inject(CreateUserUseCase);
    private readonly updateUser = inject(UpdateUserUseCase);

    // Open to every caller, though createApp() denies by default.
    @GET("/", { public: true })
    list(): User[] {
        return this.listUsers.execute();
    }

    @POST("/", { public: true, status: StatusCode.Created })
    create({ body }: { body: unknown }): User {
        return this.createUser.execute(body as CreateUserRequestDTO);
    }

    @PATCH("/:id", {
        public: true,
        params: UserParamsSchema,
        body: UpdateUserRequestSchema,
    })
    update({
        params,
        body,
    }: {
        params: UserParamsDTO;
        body: UpdateUserRequestDTO;
    }): User {
        return this.updateUser.execute(params.id, body);
    }
}
