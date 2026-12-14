import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from "@nestjs/common";
import type { Request } from "express";

/** Who is calling: "admin", "user", or undefined for an anonymous caller. */
function roleOf(header: string | undefined): "admin" | "user" | undefined {
    if (!header || !header.startsWith("Bearer ")) return undefined;
    const token = header.slice("Bearer ".length);
    if (token === process.env.ADMIN_TOKEN) return "admin";
    if (token === process.env.USER_TOKEN) return "user";
    return undefined;
}

@Injectable()
export class AdminGuard implements CanActivate {
    canActivate(context: ExecutionContext): boolean {
        const role = roleOf(context.switchToHttp().getRequest<Request>().header("authorization"));
        if (!role) throw new UnauthorizedException("A Bearer token is required");
        if (role !== "admin") throw new ForbiddenException("Only an administrator may delete users");
        return true;
    }
}
