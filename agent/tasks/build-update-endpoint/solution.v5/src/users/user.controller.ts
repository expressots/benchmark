import {
    AppError,
    GET,
    PATCH,
    POST,
    StatusCode,
    controller,
    inject,
} from "@expressots/core/next";
import {
    UpdateUserRequestSchema,
    UserParamsSchema,
    type CreateUserRequestDTO,
    type UpdateUserRequestDTO,
    type UserParamsDTO,
} from "./user.dto";
import { UserRepository, type User } from "./user.repository";

@controller("/users")
export class UserController {
    private readonly users = inject(UserRepository);

    // Open to every caller, though createApp() denies by default.
    @GET("/", { public: true })
    list(): User[] {
        return this.users.list();
    }

    @POST("/", { public: true, status: StatusCode.Created })
    create({ body }: { body: unknown }): User {
        const { name, email } = body as CreateUserRequestDTO;
        return this.users.add({ name, email });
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
        const user = this.users.update(params.id, body);
        if (!user) throw new AppError("No such user", StatusCode.NotFound);
        return user;
    }
}
