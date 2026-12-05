import { HttpError } from "expressots-v5-functional";
import { z } from "zod";
import { route } from "../deps";

const CreateOrder = z.object({
    userId: z.number(),
    items: z
        .array(z.object({ sku: z.string().min(1), quantity: z.number().int().min(1).max(99) }))
        .min(1)
        .max(20),
});
const OrderParams = z.object({ id: z.coerce.number().int() });
const OrderQuery = z.object({ userId: z.coerce.number().int().optional() });

export const createOrder = route.post("/orders", {
    body: CreateOrder,
    status: 201,
    handler: ({ body, deps }) => {
        if (!deps.users.find(body.userId)) throw new HttpError(422, `No user has id ${body.userId}`);
        return deps.orders.create(body.userId, body.items);
    },
});

export const listOrders = route.get("/orders", {
    query: OrderQuery,
    handler: ({ query, deps }) => deps.orders.list(query.userId),
});

export const getOrder = route.get("/orders/:id", {
    params: OrderParams,
    handler: ({ params, deps }) => {
        const order = deps.orders.find(params.id);
        if (!order) throw new HttpError(404, `No order has id ${params.id}`);
        return order;
    },
});
