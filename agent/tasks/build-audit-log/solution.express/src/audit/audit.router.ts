import { Router } from "express";
import { auditLog } from "./audit-log";

export const auditRouter = Router();

auditRouter.get("/", (req, res) => {
    res.json({ entries: auditLog.list() });
});
