import { GET, controller, inject } from "@expressots/core/next";
import { AuditEntry, AuditLog } from "./audit-log";

@controller("/audit")
export class AuditController {
    private readonly audit = inject(AuditLog);

    @GET("/", { public: true })
    list(): { entries: AuditEntry[] } {
        return { entries: this.audit.list() };
    }
}
