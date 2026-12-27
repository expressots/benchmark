import { provideSingleton } from "@expressots/core/next";
import type { Order } from "./order.entity";

/** Orders, kept in memory once per application. */
@provideSingleton()
export class OrderRepository {
    private readonly orders: Order[] = [];

    add(fields: Omit<Order, "id">): Order {
        const order = { id: this.orders.length + 1, ...fields };
        this.orders.push(order);
        return order;
    }

    find(id: number): Order | undefined {
        return this.orders.find((order) => order.id === id);
    }

    /** Newest first. */
    list(userId?: number): Order[] {
        return this.orders
            .filter((order) => userId === undefined || order.userId === userId)
            .reverse();
    }
}
