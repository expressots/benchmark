import { Module } from "@nestjs/common";
import { HealthController } from "./health/health.controller";
import { UserController } from "./users/user.controller";
import { UserService } from "./users/user.service";

@Module({
    controllers: [UserController, HealthController],
    providers: [UserService],
})
export class AppModule {}
