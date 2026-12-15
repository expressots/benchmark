import {
    AppError,
    DELETE,
    GET,
    POST,
    StatusCode,
    controller,
    inject,
    requireAuth,
    requireRoles,
} from "@expressots/core/next";
import { z } from "zod";
import { User, UserService } from "./user.service";

const UserParams = z.object({ id: z.coerce.number().int() });

@controller("/users")
export class UserController {
    private readonly users = inject(UserService);

    @GET("/")
    list(): User[] {
        return this.users.list();
    }

    @POST("/", { status: StatusCode.Created })
    create({ body }: { body: unknown }): User {
        const payload = body as { name: string; email: string };
        return this.users.create(payload.name, payload.email);
    }

    // 401 without a caller, 403 for a caller who is not an administrator.
    @DELETE("/:id", { params: UserParams, guards: [requireAuth(), requireRoles("admin")] })
    remove({ params }: { params: z.infer<typeof UserParams> }): void {
        if (!this.users.remove(params.id)) {
            throw new AppError(`No user has id ${params.id}`, StatusCode.NotFound);
        }
    }
}
