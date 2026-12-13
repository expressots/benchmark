import { Hono } from "hono";
import { auditLog } from "./audit-log";

export const audit = new Hono();

audit.get("/", (c) => c.json({ entries: auditLog.list() }));
