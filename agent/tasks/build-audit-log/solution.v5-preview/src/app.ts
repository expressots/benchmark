import { createApp } from "@expressots/core/next";
import { AuditModule } from "./audit/audit.module";
import { UserModule } from "./users/user.module";

export const app = createApp([UserModule, AuditModule], { prefix: "/api" });
