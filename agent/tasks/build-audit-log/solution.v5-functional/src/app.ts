import { createApp } from "expressots-v5-functional";
import { listAudit } from "./audit/audit.routes";
import { deps } from "./deps";
import { createUser, listUsers } from "./users/user.routes";

export const app = createApp({
    prefix: "/api",
    deps,
    routes: [listUsers, createUser, listAudit],
});
