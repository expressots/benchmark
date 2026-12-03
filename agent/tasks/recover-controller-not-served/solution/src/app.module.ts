import { CreateModule } from "@expressots/core";
import { ReportController } from "./reports/report.controller";
import { UserController } from "./users/user.controller";

export const AppModule = CreateModule([UserController, ReportController]);
