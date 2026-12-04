import { controller, Get } from "@expressots/adapter-express";
import { inject } from "@expressots/core";
import { AuditEntry, AuditLog } from "./audit-log";

@controller("/audit")
export class AuditController {
    constructor(@inject(AuditLog) private readonly audit: AuditLog) {}

    @Get("/")
    list(): { entries: AuditEntry[] } {
        return { entries: this.audit.list() };
    }
}
