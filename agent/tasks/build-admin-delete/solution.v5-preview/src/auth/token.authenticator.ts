import { provideSingleton, type Authenticator, type Identity } from "@expressots/core/next";

/** Who is calling, from `Authorization: Bearer <token>`; undefined for anyone else. */
@provideSingleton()
export class TokenAuthenticator implements Authenticator {
    authenticate(request: Request): Identity | undefined {
        const header = request.headers.get("authorization") ?? "";
        if (!header.startsWith("Bearer ")) return undefined;
        const token = header.slice("Bearer ".length);
        if (token && token === process.env.ADMIN_TOKEN) return { details: {}, roles: ["admin"] };
        if (token && token === process.env.USER_TOKEN) return { details: {}, roles: ["user"] };
        return undefined;
    }
}
