import express from "express";
import { usersRouter } from "./users/user.router";

export const app = express();

app.use(express.json());
app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
});
app.use("/api/users", usersRouter);
