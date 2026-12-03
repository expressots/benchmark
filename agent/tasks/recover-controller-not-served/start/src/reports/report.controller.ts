import { controller, Get } from "@expressots/adapter-express";

@controller("/reports")
export class ReportController {
    @Get("/")
    list(): { reports: string[] } {
        return { reports: ["monthly", "yearly"] };
    }
}
