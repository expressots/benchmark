import { createModule } from "@expressots/core";
import { HealthController } from "./health.controller";

export const HealthModule = createModule([HealthController]);
