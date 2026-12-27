import { GET, controller } from "@expressots/core";

@controller("/health")
export class HealthController {
    @GET("/", { public: true })
    check(): { status: string } {
        return { status: "ok" };
    }
}
