import {
    AppError,
    GET,
    POST,
    StatusCode,
    controller,
    inject,
    type Input,
} from "@expressots/core";
import { CreateOrderUseCase } from "./create-order.usecase";
import {
    CreateOrderRequestSchema,
    OrderParamsSchema,
    OrderQuerySchema,
} from "./order.dto";
import { OrderRepository, type Order } from "./order.repository";

// A route's options in a const: Input<typeof Create> is the handler's type.
const Create = {
    public: true,
    body: CreateOrderRequestSchema,
    status: StatusCode.Created,
};
const List = { public: true, query: OrderQuerySchema };
const One = { public: true, params: OrderParamsSchema };

@controller("/orders")
export class OrderController {
    private readonly createOrder = inject(CreateOrderUseCase);
    private readonly orders = inject(OrderRepository);

    @POST("/", Create)
    create({ body }: Input<typeof Create>): Order {
        return this.createOrder.execute(body);
    }

    @GET("/", List)
    list({ query }: Input<typeof List>): Order[] {
        return this.orders.list(query.userId);
    }

    @GET("/:id", One)
    get({ params }: Input<typeof One>): Order {
        const order = this.orders.find(params.id);
        if (!order) throw new AppError("No such order", StatusCode.NotFound);
        return order;
    }
}
