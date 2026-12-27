import {
    AppError,
    StatusCode,
    inject,
    provideSingleton,
    type Guard,
    type GuardContext,
} from "@expressots/core/next";
import { ENV } from "../env";
import { sameToken } from "./token.authenticator";

/** Lets a request through that holds the API key: 401 without one, 403 with another. */
@provideSingleton()
export class ApiKeyGuard implements Guard {
    readonly name = "apiKey";
    private readonly env = inject(ENV);

    check({ request }: GuardContext): boolean {
        const key = request.headers.get("x-api-key");
        if (!key)
            throw new AppError(
                "An API key is required",
                StatusCode.Unauthorized,
            );
        if (!sameToken(key, this.env.API_KEY))
            throw new AppError(
                "The API key is not valid",
                StatusCode.Forbidden,
            );
        return true;
    }
}
