import { Module } from "expressots-v5-decorators-standard";
import { AuditController } from "./audit/audit.controller";
import { AuditLog } from "./audit/audit-log";
import { UserController } from "./users/user.controller";
import { UserService } from "./users/user.service";

@Module({
    controllers: [UserController, AuditController],
    providers: [UserService, AuditLog],
})
export class AppModule {}
