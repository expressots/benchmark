import { Controller, Get } from "expressots-v5-decorators-standard";

@Controller("/health")
export class HealthController {
    @Get()
    check(): { status: string } {
        return { status: "ok" };
    }
}
