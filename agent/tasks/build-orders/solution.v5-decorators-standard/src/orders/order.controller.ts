import { Controller, Get, HttpError, inject, Post } from "expressots-v5-decorators-standard";
import { z } from "zod";
import { UserService } from "../users/user.service";
import { Order, OrderService } from "./order.service";

const CreateOrder = z.object({
    userId: z.number(),
    items: z
        .array(z.object({ sku: z.string().min(1), quantity: z.number().int().min(1).max(99) }))
        .min(1)
        .max(20),
});
const OrderParams = z.object({ id: z.coerce.number().int() });
const OrderQuery = z.object({ userId: z.coerce.number().int().optional() });

@Controller("/orders")
export class OrderController {
    private readonly orders = inject(OrderService);
    private readonly users = inject(UserService);

    @Post("/", { body: CreateOrder, status: 201 })
    create({ body }: { body: z.infer<typeof CreateOrder> }): Order {
        if (!this.users.find(body.userId)) throw new HttpError(422, `No user has id ${body.userId}`);
        return this.orders.create(body.userId, body.items);
    }

    @Get("/", { query: OrderQuery })
    list({ query }: { query: z.infer<typeof OrderQuery> }): Order[] {
        return this.orders.list(query.userId);
    }

    @Get("/:id", { params: OrderParams })
    get({ params }: { params: z.infer<typeof OrderParams> }): Order {
        const order = this.orders.find(params.id);
        if (!order) throw new HttpError(404, `No order has id ${params.id}`);
        return order;
    }
}
