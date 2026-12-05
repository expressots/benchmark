import { createApp } from "expressots-v5-decorators";
import { AppModule } from "./app.module";

export const app = createApp(AppModule, { prefix: "/api" });
