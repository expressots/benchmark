import { createModule } from "@expressots/core";
import { ENV, env } from "./env";
import { MeController } from "./me.controller";

export const AppModule = createModule([
    MeController,
    { provide: ENV, useValue: env },
]);
