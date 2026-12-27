import { z } from "zod";

/** What `POST /users` is sent. */
export interface CreateUserRequestDTO {
    name: string;
    email: string;
}

/** `/users/:id`: the id, as a number. */
export const UserParamsSchema = z.object({ id: z.coerce.number().int() });
export type UserParamsDTO = z.infer<typeof UserParamsSchema>;

/** What `PATCH /users/:id` accepts: one of the two at least, and nothing else. */
export const UpdateUserRequestSchema = z
    .strictObject({
        name: z.string().min(2).optional(),
        email: z.email().optional(),
    })
    .refine((body) => body.name !== undefined || body.email !== undefined, {
        message: "name or email is required",
    });
export type UpdateUserRequestDTO = z.infer<typeof UpdateUserRequestSchema>;
