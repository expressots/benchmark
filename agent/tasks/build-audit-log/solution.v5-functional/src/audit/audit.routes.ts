import { route } from "../deps";

export const listAudit = route.get("/audit", {
    handler: ({ deps }) => ({ entries: deps.audit.list() }),
});
