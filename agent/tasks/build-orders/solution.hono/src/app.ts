import { Hono } from "hono";
import { orders } from "./orders/order.routes";
import { users } from "./users/user.routes";

export const app = new Hono().basePath("/api");

app.route("/users", users);
app.route("/orders", orders);
