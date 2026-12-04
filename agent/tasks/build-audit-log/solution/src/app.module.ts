import { CreateModule } from "@expressots/core";
import { AuditController } from "./audit/audit.controller";
import { UserController } from "./users/user.controller";

export const AppModule = CreateModule([UserController, AuditController]);
