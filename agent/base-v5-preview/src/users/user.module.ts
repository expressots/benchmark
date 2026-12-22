import { createModule } from "@expressots/core/next";
import { UserController } from "./user.controller";

export const UserModule = createModule([UserController]);
