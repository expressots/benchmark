import { Controller, Get } from "expressots-v5-decorators";

@Controller("/health")
export class HealthController {
    @Get()
    check(): { status: string } {
        return { status: "ok" };
    }
}
