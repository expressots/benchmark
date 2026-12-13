import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { z } from "zod";
import { userService } from "../users/user.service";
import { orderService } from "./order.service";

const CreateOrder = z.object({
    userId: z.number(),
    items: z.array(z.object({ sku: z.string().min(1), quantity: z.number().int().min(1).max(99) })).min(1).max(20),
});
const OrderParams = z.object({ id: z.coerce.number().int() });
const OrderQuery = z.object({ userId: z.coerce.number().int().optional() });

export const orders = new Hono();

orders.post("/", zValidator("json", CreateOrder), (c) => {
    const { userId, items } = c.req.valid("json");
    if (!userService.find(userId)) return c.json({ message: `No user has id ${userId}` }, 422);
    return c.json(orderService.create(userId, items), 201);
});

orders.get("/", zValidator("query", OrderQuery), (c) => c.json(orderService.list(c.req.valid("query").userId)));

orders.get("/:id", zValidator("param", OrderParams), (c) => {
    const { id } = c.req.valid("param");
    const order = orderService.find(id);
    if (!order) return c.json({ message: `No order has id ${id}` }, 404);
    return c.json(order);
});
