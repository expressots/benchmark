import express from "express";
import { ordersRouter } from "./orders/order.router";
import { usersRouter } from "./users/user.router";

export const app = express();

app.use(express.json());
app.use("/api/users", usersRouter);
app.use("/api/orders", ordersRouter);
