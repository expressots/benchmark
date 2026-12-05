import { Controller, Get, inject } from "expressots-v5-decorators-standard";
import { AuditEntry, AuditLog } from "./audit-log";

@Controller("/audit")
export class AuditController {
    private readonly audit = inject(AuditLog);

    @Get()
    list(): { entries: AuditEntry[] } {
        return { entries: this.audit.list() };
    }
}
