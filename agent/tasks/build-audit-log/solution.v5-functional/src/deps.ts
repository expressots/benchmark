import { router } from "expressots-v5-functional";
import { AuditLog } from "./audit/audit-log";
import { UserService } from "./users/user.service";

const audit = new AuditLog();

/** Everything the routes depend on, created once when the application starts. */
export const deps = {
    audit,
    users: new UserService(audit),
};

export type Deps = typeof deps;

/** Route factories whose handlers receive `deps`. */
export const route = router<Deps>();
