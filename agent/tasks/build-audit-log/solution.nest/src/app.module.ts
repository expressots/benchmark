import { Module } from "@nestjs/common";
import { AuditController } from "./audit/audit.controller";
import { AuditLog } from "./audit/audit-log";
import { UserController } from "./users/user.controller";
import { UserService } from "./users/user.service";

@Module({
    controllers: [UserController, AuditController],
    providers: [UserService, AuditLog],
})
export class AppModule {}
