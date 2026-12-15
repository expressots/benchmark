import { AppError, GET, PATCH, POST, StatusCode, controller, inject } from "@expressots/core/next";
import { z } from "zod";
import { User, UserService } from "./user.service";

const UserParams = z.object({ id: z.coerce.number().int() });

const UpdateUser = z
    .strictObject({ name: z.string().min(2).optional(), email: z.email().optional() })
    .refine((body) => body.name !== undefined || body.email !== undefined, {
        message: "name or email is required",
    });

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

    @PATCH("/:id", { params: UserParams, body: UpdateUser })
    update({ params, body }: { params: z.infer<typeof UserParams>; body: z.infer<typeof UpdateUser> }): User {
        const user = this.users.update(params.id, body);
        if (!user) throw new AppError(`No user has id ${params.id}`, StatusCode.NotFound);
        return user;
    }
}
