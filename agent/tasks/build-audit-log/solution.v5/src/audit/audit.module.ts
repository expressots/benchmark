import { createModule } from "@expressots/core/next";
import { AuditController } from "./audit.controller";

export const AuditModule = createModule([AuditController]);
