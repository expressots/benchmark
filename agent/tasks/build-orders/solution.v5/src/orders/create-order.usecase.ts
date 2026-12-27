import {
    AppError,
    StatusCode,
    inject,
    provideSingleton,
} from "@expressots/core/next";
import { UserRepository } from "../users/user.repository";
import type { CreateOrderRequestDTO } from "./order.dto";
import type { Order } from "./order.entity";
import { OrderRepository } from "./order.repository";

@provideSingleton()
export class CreateOrderUseCase {
    private readonly orders = inject(OrderRepository);
    private readonly users = inject(UserRepository);

    execute({ userId, items }: CreateOrderRequestDTO): Order {
        if (!this.users.find(userId))
            throw new AppError("No such user", StatusCode.UnprocessableEntity);
        const itemCount = items.reduce((sum, { quantity }) => sum + quantity, 0);
        return this.orders.add({ userId, items, itemCount });
    }
}
