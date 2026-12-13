import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from "@nestjs/common";
import type { Request } from "express";

@Injectable()
export class ApiKeyGuard implements CanActivate {
    canActivate(context: ExecutionContext): boolean {
        const key = context.switchToHttp().getRequest<Request>().header("x-api-key");
        if (key === undefined) throw new UnauthorizedException("An x-api-key header is required");
        if (key !== process.env.API_KEY) throw new ForbiddenException("The API key is not valid");
        return true;
    }
}
