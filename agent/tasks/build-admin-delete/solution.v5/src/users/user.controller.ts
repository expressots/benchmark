import {
    AppError,
    DELETE,
    GET,
    POST,
    StatusCode,
    controller,
    inject,
    type Input,
} from "@expressots/core";
import { Roles } from "../auth/roles";
import { UserParamsSchema, type CreateUserRequestDTO } from "./user.dto";
import { UserRepository, type User } from "./user.repository";

// A route's options in a const: Input<typeof Create> is the handler's type.
const Create = { public: true, status: StatusCode.Created };
const Remove = {
    params: UserParamsSchema,
    guards: [Roles.require("admin")],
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

    @DELETE("/:id", Remove)
    remove({ params }: Input<typeof Remove>): void {
        if (!this.users.remove(params.id))
            throw new AppError("No such user", StatusCode.NotFound);
    }
}
