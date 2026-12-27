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
    .strictObject({ name: z.string().min(2), email: z.email() })
    .partial()
    .refine((body) => Object.keys(body).length > 0, "Give a name or an email");
export type UpdateUserRequestDTO = z.infer<typeof UpdateUserRequestSchema>;
