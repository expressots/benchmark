import { Controller, Get } from "@nestjs/common";
import { AuditEntry, AuditLog } from "./audit-log";

@Controller("audit")
export class AuditController {
    constructor(private readonly audit: AuditLog) {}

    @Get()
    list(): { entries: AuditEntry[] } {
        return { entries: this.audit.list() };
    }
}
