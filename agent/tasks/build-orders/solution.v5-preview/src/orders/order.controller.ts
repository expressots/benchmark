import { AppError, GET, POST, StatusCode, controller, inject } from "@expressots/core/next";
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

@controller("/orders")
export class OrderController {
    private readonly orders = inject(OrderService);
    private readonly users = inject(UserService);

    @POST("/", { body: CreateOrder, status: StatusCode.Created })
    create({ body }: { body: z.infer<typeof CreateOrder> }): Order {
        if (!this.users.find(body.userId)) {
            throw new AppError(`No user has id ${body.userId}`, StatusCode.UnprocessableEntity);
        }
        return this.orders.create(body.userId, body.items);
    }

    @GET("/", { query: OrderQuery })
    list({ query }: { query: z.infer<typeof OrderQuery> }): Order[] {
        return this.orders.list(query.userId);
    }

    @GET("/:id", { params: OrderParams })
    get({ params }: { params: z.infer<typeof OrderParams> }): Order {
        const order = this.orders.find(params.id);
        if (!order) throw new AppError(`No order has id ${params.id}`, StatusCode.NotFound);
        return order;
    }
}
