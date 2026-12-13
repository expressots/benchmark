import express from "express";
import { usersRouter } from "./users/user.router";

export const app = express();

app.use(express.json());
app.use("/api/users", usersRouter);
