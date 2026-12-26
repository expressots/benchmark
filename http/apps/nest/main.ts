import "reflect-metadata";
import {
    Controller,
    Get,
    Injectable,
    Module,
    Req,
    UnauthorizedException,
    UseGuards,
    type CanActivate,
    type ExecutionContext,
} from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { Request, Response } from "express";

interface Account {
    name: string;
}

type CallerRequest = Request & { caller: Account };

const ADA: Account = { name: "Ada" };

/** The caller, from `Authorization: Bearer <token>`. The same check as in the other servers. */
@Injectable()
class TokenGuard implements CanActivate {
    canActivate(context: ExecutionContext): boolean {
        const http = context.switchToHttp();
        const request = http.getRequest<CallerRequest>();
        const header = request.headers.authorization ?? "";
        if (!header.startsWith("Bearer ") || header.slice("Bearer ".length) !== process.env.BENCH_TOKEN) {
            http.getResponse<Response>().setHeader("WWW-Authenticate", "Bearer");
            throw new UnauthorizedException({ message: "A Bearer token is required" });
        }
        request.caller = ADA;
        return true;
    }
}

@Controller()
class HelloController {
    @Get("hello")
    hello(): { message: string } {
        return { message: "Hello, world" };
    }

    @UseGuards(TokenGuard)
    @Get("me")
    me(@Req() request: CallerRequest): { message: string } {
        return { message: `Hello, ${request.caller.name}` };
    }
}

@Module({ controllers: [HelloController] })
class AppModule {}

async function main(): Promise<void> {
    const app = await NestFactory.create(AppModule, { logger: false });
    await app.listen(Number(process.env.PORT), "127.0.0.1");
}

void main();
