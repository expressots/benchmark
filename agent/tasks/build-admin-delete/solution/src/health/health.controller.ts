import { controller, Get } from "@expressots/adapter-express";

@controller("/health")
export class HealthController {
    @Get("/")
    check(): { status: string } {
        return { status: "ok" };
    }
}
