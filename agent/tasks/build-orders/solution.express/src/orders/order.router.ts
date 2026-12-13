import { Router } from "express";
import { z } from "zod";
import { userService } from "../users/user.service";
import { orderService } from "./order.service";

const CreateOrder = z.object({
    userId: z.number(),
    items: z.array(z.object({ sku: z.string().min(1), quantity: z.number().int().min(1).max(99) })).min(1).max(20),
});
const OrderParams = z.object({ id: z.coerce.number().int() });
const OrderQuery = z.object({ userId: z.coerce.number().int().optional() });

export const ordersRouter = Router();

ordersRouter.post("/", (req, res) => {
    const body = CreateOrder.safeParse(req.body);
    if (!body.success) {
        res.status(400).json({ message: "Invalid order", errors: body.error.issues });
        return;
    }
    if (!userService.find(body.data.userId)) {
        res.status(422).json({ message: `No user has id ${body.data.userId}` });
        return;
    }
    res.status(201).json(orderService.create(body.data.userId, body.data.items));
});

ordersRouter.get("/", (req, res) => {
    const query = OrderQuery.safeParse(req.query);
    if (!query.success) {
        res.status(400).json({ message: "Invalid query", errors: query.error.issues });
        return;
    }
    res.json(orderService.list(query.data.userId));
});

ordersRouter.get("/:id", (req, res) => {
    const params = OrderParams.safeParse(req.params);
    if (!params.success) {
        res.status(400).json({ message: "Invalid id", errors: params.error.issues });
        return;
    }
    const order = orderService.find(params.data.id);
    if (!order) {
        res.status(404).json({ message: `No order has id ${params.data.id}` });
        return;
    }
    res.json(order);
});
