import { Hono } from "hono";
import { audit } from "./audit/audit.routes";
import { users } from "./users/user.routes";

export const app = new Hono().basePath("/api");

app.route("/users", users);
app.route("/audit", audit);
