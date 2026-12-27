import { createApp, requireAuth } from "@expressots/core/next";
import { AppModule } from "./app.module";
import { TokenAuthenticator } from "./auth/token.authenticator";
import { OrderModule } from "./orders/order.module";
import { UserModule } from "./users/user.module";

export const app = createApp([AppModule, UserModule, OrderModule], {
    prefix: "/api",
    authenticate: TokenAuthenticator,
    // Deny by default: every route needs a caller unless it is marked public.
    guards: [requireAuth()],
});
