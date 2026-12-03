import { CreateModule } from "@expressots/core";
import { UserController } from "./users/user.controller";

export const AppModule = CreateModule([UserController]);
