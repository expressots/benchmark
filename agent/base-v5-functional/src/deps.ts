import { router } from "expressots-v5-functional";
import { UserService } from "./users/user.service";

/** Everything the routes depend on, created once when the application starts. */
export const deps = {
    users: new UserService(),
};

export type Deps = typeof deps;

/** Route factories whose handlers receive `deps`. */
export const route = router<Deps>();
