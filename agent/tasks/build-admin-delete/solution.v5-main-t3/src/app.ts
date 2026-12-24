import { createApp } from "@expressots/core/next";
import { authenticate } from "./auth/authenticate";
import { HealthModule } from "./health/health.module";
import { UserModule } from "./users/user.module";

export const app = createApp([UserModule, HealthModule], { prefix: "/api", authenticate });
