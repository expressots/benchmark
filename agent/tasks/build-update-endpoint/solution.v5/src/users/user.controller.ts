import {
    AppError,
    GET,
    PATCH,
    POST,
    StatusCode,
    controller,
    inject,
    type Input,
} from "@expressots/core";
import {
    UpdateUserRequestSchema,
    UserParamsSchema,
    type CreateUserRequestDTO,
} from "./user.dto";
import { UserRepository, type User } from "./user.repository";

// A route's options in a const: Input<typeof Create> is the handler's type.
const Create = { public: true, status: StatusCode.Created };
const Update = {
    public: true,
    params: UserParamsSchema,
    body: UpdateUserRequestSchema,
};

@controller("/users")
export class UserController {
    private readonly users = inject(UserRepository);

    // Open to every caller, though createApp() denies by default.
    @GET("/", { public: true })
    list(): User[] {
        return this.users.list();
    }

    @POST("/", Create)
    create({ body }: Input<typeof Create>): User {
        const { name, email } = body as CreateUserRequestDTO;
        return this.users.add({ name, email });
    }

    @PATCH("/:id", Update)
    update({ params, body }: Input<typeof Update>): User {
        const user = this.users.update(params.id, body);
        if (!user) throw new AppError("No such user", StatusCode.NotFound);
        return user;
    }
}
