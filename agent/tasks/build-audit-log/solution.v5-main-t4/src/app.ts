import { createApp } from "@expressots/core/next";
import { AuditController } from "./audit/audit.controller";
import { UserModule } from "./users/user.module";

export const app = createApp([UserModule, AuditController], { prefix: "/api" });
