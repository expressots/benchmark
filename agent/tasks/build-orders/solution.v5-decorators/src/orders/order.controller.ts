import { Body, Controller, Get, HttpError, Inject, Param, Post, Query } from "expressots-v5-decorators";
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
    constructor(
        @Inject(OrderService) private readonly orders: OrderService,
        @Inject(UserService) private readonly users: UserService,
    ) {}

    @Post("/", { body: CreateOrder, status: 201 })
    create(@Body() body: z.infer<typeof CreateOrder>): Order {
        if (!this.users.find(body.userId)) throw new HttpError(422, `No user has id ${body.userId}`);
        return this.orders.create(body.userId, body.items);
    }

    @Get("/", { query: OrderQuery })
    list(@Query("userId") userId: number | undefined): Order[] {
        return this.orders.list(userId);
    }

    @Get("/:id", { params: OrderParams })
    get(@Param("id") id: number): Order {
        const order = this.orders.find(id);
        if (!order) throw new HttpError(404, `No order has id ${id}`);
        return order;
    }
}
