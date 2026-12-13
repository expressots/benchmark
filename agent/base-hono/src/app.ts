import { Hono } from "hono";
import { users } from "./users/user.routes";

export const app = new Hono().basePath("/api");

app.route("/users", users);
