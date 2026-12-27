import {
    GET,
    POST,
    StatusCode,
    controller,
    inject,
    type Input,
} from "@expressots/core";
import { CreateUserUseCase } from "./create-user.usecase";
import type { CreateUserRequestDTO } from "./user.dto";
import { UserRepository, type User } from "./user.repository";

// A route's options in a const: Input<typeof Create> is the handler's type.
const Create = { public: true, status: StatusCode.Created };

@controller("/users")
export class UserController {
    private readonly users = inject(UserRepository);
    private readonly createUser = inject(CreateUserUseCase);

    // Open to every caller, though createApp() denies by default.
    @GET("/", { public: true })
    list(): User[] {
        return this.users.list();
    }

    @POST("/", Create)
    create({ body }: Input<typeof Create>): User {
        return this.createUser.execute(body as CreateUserRequestDTO);
    }
}
