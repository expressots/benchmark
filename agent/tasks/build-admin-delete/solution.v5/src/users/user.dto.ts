import { z } from "zod";

/** What `POST /users` is sent. */
export interface CreateUserRequestDTO {
    name: string;
    email: string;
}

/** `/users/:id`: the id, as a number. */
export const UserParamsSchema = z.object({ id: z.coerce.number().int() });
export type UserParamsDTO = z.infer<typeof UserParamsSchema>;
