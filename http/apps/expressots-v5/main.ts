import {
    controller,
    createApp,
    createModule,
    GET,
    provideSingleton,
    requireAuth,
    type Authenticator,
    type Identity,
    type Principal,
} from "@expressots/core/next";
import { serve } from "@expressots/micro/node";

interface Account {
    name: string;
}

const ADA: Identity<Account> = { details: { name: "Ada" } };

/** The caller, from `Authorization: Bearer <token>`. The same check as in the other servers. */
@provideSingleton()
class TokenAuthenticator implements Authenticator<Account> {
    authenticate(request: Request): Identity<Account> | undefined {
        const header = request.headers.get("authorization") ?? "";
        if (!header.startsWith("Bearer ") || header.slice("Bearer ".length) !== process.env.BENCH_TOKEN) {
            return undefined;
        }
        return ADA;
    }
}

@controller("/")
class HelloController {
    @GET("/hello")
    hello(): { message: string } {
        return { message: "Hello, world" };
    }

    @GET("/me", { guards: [requireAuth<Account>()] })
    me({ principal }: { principal: Principal<Account> }): { message: string } {
        return { message: `Hello, ${principal.details.name}` };
    }
}

const app = createApp([createModule([HelloController])], { authenticate: TokenAuthenticator });

void serve(app, { port: Number(process.env.PORT), hostname: "127.0.0.1" });
