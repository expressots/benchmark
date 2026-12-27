import { createModule } from "@expressots/core";
import { ENV, env } from "./env";

export const AppModule = createModule([{ provide: ENV, useValue: env }]);
