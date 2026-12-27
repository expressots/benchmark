import {
    AppError,
    GET,
    POST,
    StatusCode,
    controller,
    inject,
} from "@expressots/core/next";
import { CreateOrderUseCase } from "./create-order.usecase";
import {
    CreateOrderRequestSchema,
    OrderParamsSchema,
    OrderQuerySchema,
    type CreateOrderRequestDTO,
    type OrderParamsDTO,
    type OrderQueryDTO,
} from "./order.dto";
import type { Order } from "./order.entity";
import { OrderRepository } from "./order.repository";

@controller("/orders")
export class OrderController {
    private readonly createOrder = inject(CreateOrderUseCase);
    private readonly orders = inject(OrderRepository);

    @POST("/", {
        public: true,
        body: CreateOrderRequestSchema,
        status: StatusCode.Created,
    })
    create({ body }: { body: CreateOrderRequestDTO }): Order {
        return this.createOrder.execute(body);
    }

    @GET("/", { public: true, query: OrderQuerySchema })
    list({ query }: { query: OrderQueryDTO }): Order[] {
        return this.orders.list(query.userId);
    }

    @GET("/:id", { public: true, params: OrderParamsSchema })
    get({ params }: { params: OrderParamsDTO }): Order {
        const order = this.orders.find(params.id);
        if (!order) throw new AppError("No such order", StatusCode.NotFound);
        return order;
    }
}
