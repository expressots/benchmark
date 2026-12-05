import { CreateModule } from "@expressots/core";
import { OrderController } from "./orders/order.controller";
import { UserController } from "./users/user.controller";

export const AppModule = CreateModule([UserController, OrderController]);
