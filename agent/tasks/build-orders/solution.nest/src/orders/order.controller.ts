import { Body, Controller, Get, NotFoundException, Param, ParseIntPipe, Post, Query, UnprocessableEntityException } from "@nestjs/common";
import { UserService } from "../users/user.service";
import { CreateOrderDto } from "./create-order.dto";
import { Order, OrderService } from "./order.service";

@Controller("orders")
export class OrderController {
    constructor(
        private readonly orders: OrderService,
        private readonly users: UserService,
    ) {}

    @Post()
    create(@Body() body: CreateOrderDto): Order {
        if (!this.users.find(body.userId)) throw new UnprocessableEntityException(`No user has id ${body.userId}`);
        return this.orders.create(body.userId, body.items);
    }

    @Get()
    list(@Query("userId", new ParseIntPipe({ optional: true })) userId?: number): Order[] {
        return this.orders.list(userId);
    }

    @Get(":id")
    get(@Param("id", ParseIntPipe) id: number): Order {
        const order = this.orders.find(id);
        if (!order) throw new NotFoundException(`No order has id ${id}`);
        return order;
    }
}
