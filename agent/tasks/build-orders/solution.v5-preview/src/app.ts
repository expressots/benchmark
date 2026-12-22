import { createApp } from "@expressots/core/next";
import { OrderModule } from "./orders/order.module";
import { UserModule } from "./users/user.module";

export const app = createApp([UserModule, OrderModule], { prefix: "/api" });
