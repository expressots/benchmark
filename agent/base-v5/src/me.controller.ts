import { GET, controller, requireAuth, type Input } from "@expressots/core";
import type { Account } from "./auth/token.authenticator";

const Me = { guards: [requireAuth<Account>()] };

@controller("/me")
export class MeController {
    // The one route that needs a caller: test/built/ asks it without a token.
    @GET("/", Me)
    me({ principal }: Input<typeof Me>): Account {
        return principal.details;
    }
}
