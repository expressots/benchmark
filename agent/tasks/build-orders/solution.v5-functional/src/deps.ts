import { router } from "expressots-v5-functional";
import { OrderService } from "./orders/order.service";
import { UserService } from "./users/user.service";

/** Everything the routes depend on, created once when the application starts. */
export const deps = {
    users: new UserService(),
    orders: new OrderService(),
};

export type Deps = typeof deps;

/** Route factories whose handlers receive `deps`. */
export const route = router<Deps>();
