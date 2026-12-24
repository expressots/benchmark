import { createApp } from "@expressots/core/next";
import { OrderController } from "./orders/order.controller";
import { UserModule } from "./users/user.module";

export const app = createApp([UserModule, OrderController], { prefix: "/api" });
