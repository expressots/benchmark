import { Module } from "expressots-v5-decorators-standard";
import { UserController } from "./users/user.controller";
import { UserService } from "./users/user.service";

@Module({
    controllers: [UserController],
    providers: [UserService],
})
export class AppModule {}
