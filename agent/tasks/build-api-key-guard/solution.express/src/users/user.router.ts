import { NextFunction, Request, Response, Router } from "express";
import { userService } from "./user.service";

function requireApiKey(req: Request, res: Response, next: NextFunction): void {
    const key = req.get("x-api-key");
    if (key === undefined) {
        res.status(401).json({ message: "An x-api-key header is required" });
        return;
    }
    if (key !== process.env.API_KEY) {
        res.status(403).json({ message: "The API key is not valid" });
        return;
    }
    next();
}

export const usersRouter = Router();

usersRouter.get("/", (req, res) => {
    res.json(userService.list());
});

usersRouter.post("/", requireApiKey, (req, res) => {
    const { name, email } = req.body as { name: string; email: string };
    res.status(201).json(userService.create(name, email));
});
