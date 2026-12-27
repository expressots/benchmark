import { createModule } from "@expressots/core/next";
import { OrderController } from "./order.controller";

export const OrderModule = createModule([OrderController]);
