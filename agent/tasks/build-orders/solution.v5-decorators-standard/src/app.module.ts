import { Module } from "expressots-v5-decorators-standard";
import { OrderController } from "./orders/order.controller";
import { OrderService } from "./orders/order.service";
import { UserController } from "./users/user.controller";
import { UserService } from "./users/user.service";

@Module({
    controllers: [UserController, OrderController],
    providers: [UserService, OrderService],
})
export class AppModule {}
