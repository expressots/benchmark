import {
    AppError,
    DELETE,
    GET,
    POST,
    StatusCode,
    controller,
    inject,
} from "@expressots/core/next";
import { Roles } from "../auth/roles";
import {
    UserParamsSchema,
    type CreateUserRequestDTO,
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

    @DELETE("/:id", {
        params: UserParamsSchema,
        guards: [Roles.require("admin")],
    })
    remove({ params }: { params: UserParamsDTO }): void {
        if (!this.users.remove(params.id))
            throw new AppError("No such user", StatusCode.NotFound);
    }
}
