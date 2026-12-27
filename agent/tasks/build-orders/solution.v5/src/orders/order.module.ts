import { createModule } from "@expressots/core";
import { OrderController } from "./order.controller";

export const OrderModule = createModule([OrderController]);
