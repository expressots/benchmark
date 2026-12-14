import { NextFunction, Request, Response, Router } from "express";
import { userService } from "./user.service";

/** Who is calling: "admin", "user", or undefined for an anonymous caller. */
function roleOf(header: string | undefined): "admin" | "user" | undefined {
    if (!header || !header.startsWith("Bearer ")) return undefined;
    const token = header.slice("Bearer ".length);
    if (token === process.env.ADMIN_TOKEN) return "admin";
    if (token === process.env.USER_TOKEN) return "user";
    return undefined;
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
    const role = roleOf(req.get("authorization"));
    if (!role) {
        res.status(401).json({ message: "A Bearer token is required" });
        return;
    }
    if (role !== "admin") {
        res.status(403).json({ message: "Only an administrator may delete users" });
        return;
    }
    next();
}

export const usersRouter = Router();

usersRouter.get("/", (req, res) => {
    res.json(userService.list());
});

usersRouter.post("/", (req, res) => {
    const { name, email } = req.body as { name: string; email: string };
    res.status(201).json(userService.create(name, email));
});

usersRouter.delete("/:id", requireAdmin, (req, res) => {
    if (!userService.remove(Number(req.params.id))) {
        res.status(404).json({ message: `No user has id ${req.params.id}` });
        return;
    }
    res.status(204).end();
});
