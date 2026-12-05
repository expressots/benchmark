import { Controller, Get, Inject } from "expressots-v5-decorators";
import { AuditEntry, AuditLog } from "./audit-log";

@Controller("/audit")
export class AuditController {
    constructor(@Inject(AuditLog) private readonly audit: AuditLog) {}

    @Get()
    list(): { entries: AuditEntry[] } {
        return { entries: this.audit.list() };
    }
}
