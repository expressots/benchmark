import { GET, controller } from "@expressots/core/next";

@controller("/health")
export class HealthController {
    @GET("/")
    check(): { status: string } {
        return { status: "ok" };
    }
}
