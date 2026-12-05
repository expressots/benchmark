import { body, controller, Get, Http, param, Post, query, response } from "@expressots/adapter-express";
import { inject } from "@expressots/core";
import type { Response } from "express";
import { UserService } from "../users/user.service";
import { Order, OrderItem, OrderService } from "./order.service";

function isValidOrder(payload: unknown): payload is { userId: number; items: OrderItem[] } {
    if (typeof payload !== "object" || payload === null) return false;
    const { userId, items } = payload as { userId?: unknown; items?: unknown };
    if (typeof userId !== "number" || !Array.isArray(items) || items.length < 1 || items.length > 20) return false;
    return items.every(
        (item) =>
            typeof item?.sku === "string" &&
            item.sku.length > 0 &&
            Number.isInteger(item.quantity) &&
            item.quantity >= 1 &&
            item.quantity <= 99,
    );
}

@controller("/orders")
export class OrderController {
    constructor(
        @inject(OrderService) private readonly orders: OrderService,
        @inject(UserService) private readonly users: UserService,
    ) {}

    @Post("/")
    @Http(201)
    create(@body() payload: unknown, @response() res: Response): Order | Response {
        if (!isValidOrder(payload)) return res.status(400).json({ message: "Invalid order" });
        if (!this.users.find(payload.userId)) {
            return res.status(422).json({ message: `No user has id ${payload.userId}` });
        }
        return this.orders.create(payload.userId, payload.items);
    }

    @Get("/")
    list(@query("userId") userId: string | undefined): Order[] {
        return this.orders.list(userId === undefined ? undefined : Number(userId));
    }

    @Get("/:id")
    get(@param("id") id: string, @response() res: Response): Order | Response {
        const order = this.orders.find(Number(id));
        return order ?? res.status(404).json({ message: `No order has id ${id}` });
    }
}
