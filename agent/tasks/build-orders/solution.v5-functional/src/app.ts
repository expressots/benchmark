import { createApp } from "expressots-v5-functional";
import { deps } from "./deps";
import { createOrder, getOrder, listOrders } from "./orders/order.routes";
import { createUser, listUsers } from "./users/user.routes";

export const app = createApp({
    prefix: "/api",
    deps,
    routes: [listUsers, createUser, createOrder, listOrders, getOrder],
});
