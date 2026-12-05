import { provideSingleton } from "@expressots/core";

export interface OrderItem {
    sku: string;
    quantity: number;
}

export interface Order {
    id: number;
    userId: number;
    items: OrderItem[];
    itemCount: number;
}

@provideSingleton(OrderService)
export class OrderService {
    private readonly orders: Order[] = [];

    create(userId: number, items: OrderItem[]): Order {
        const order = {
            id: this.orders.length + 1,
            userId,
            items,
            itemCount: items.reduce((total, item) => total + item.quantity, 0),
        };
        this.orders.push(order);
        return order;
    }

    find(id: number): Order | undefined {
        return this.orders.find((order) => order.id === id);
    }

    list(userId?: number): Order[] {
        return this.orders.filter((order) => userId === undefined || order.userId === userId).reverse();
    }
}
