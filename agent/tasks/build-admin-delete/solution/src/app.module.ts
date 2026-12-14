import { CreateModule } from "@expressots/core";
import { HealthController } from "./health/health.controller";
import { UserController } from "./users/user.controller";

export const AppModule = CreateModule([UserController, HealthController]);
