import { Hono } from "hono";
import { users } from "./users/user.routes";

export const app = new Hono().basePath("/api");

app.get("/health", (c) => c.json({ status: "ok" }));
app.route("/users", users);
