import express from "express";
import { auditRouter } from "./audit/audit.router";
import { usersRouter } from "./users/user.router";

export const app = express();

app.use(express.json());
app.use("/api/users", usersRouter);
app.use("/api/audit", auditRouter);
