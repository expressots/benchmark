import { createApp } from "@expressots/core/next";
import { TokenAuthenticator } from "./auth/token.authenticator";
import { HealthController } from "./health/health.controller";
import { UserModule } from "./users/user.module";

export const app = createApp([UserModule, HealthController], {
    prefix: "/api",
    authenticate: TokenAuthenticator,
});
