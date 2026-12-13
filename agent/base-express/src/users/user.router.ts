import { Router } from "express";
import { userService } from "./user.service";

export const usersRouter = Router();

usersRouter.get("/", (req, res) => {
    res.json(userService.list());
});

usersRouter.post("/", (req, res) => {
    const { name, email } = req.body as { name: string; email: string };
    res.status(201).json(userService.create(name, email));
});
