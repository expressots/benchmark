import { Router } from "express";
import { z } from "zod";
import { userService } from "./user.service";

const UserParams = z.object({ id: z.coerce.number().int() });
const UpdateUser = z
    .strictObject({ name: z.string().min(2).optional(), email: z.email().optional() })
    .refine((body) => body.name !== undefined || body.email !== undefined, { message: "name or email is required" });

export const usersRouter = Router();

usersRouter.get("/", (req, res) => {
    res.json(userService.list());
});

usersRouter.post("/", (req, res) => {
    const { name, email } = req.body as { name: string; email: string };
    res.status(201).json(userService.create(name, email));
});

usersRouter.patch("/:id", (req, res) => {
    const params = UserParams.safeParse(req.params);
    const body = UpdateUser.safeParse(req.body);
    if (!params.success || !body.success) {
        res.status(400).json({ message: "Invalid request", errors: [...(params.error?.issues ?? []), ...(body.error?.issues ?? [])] });
        return;
    }
    const user = userService.update(params.data.id, body.data);
    if (!user) {
        res.status(404).json({ message: `No user has id ${params.data.id}` });
        return;
    }
    res.json(user);
});
