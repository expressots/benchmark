import { createModule } from "@expressots/core/next";
import { ENV, env } from "./env";

export const AppModule = createModule([{ provide: ENV, useValue: env }]);
