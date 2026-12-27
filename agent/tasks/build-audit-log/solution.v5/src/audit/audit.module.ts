import { createModule } from "@expressots/core";
import { AuditController } from "./audit.controller";

export const AuditModule = createModule([AuditController]);
