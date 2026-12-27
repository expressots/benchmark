import { createModule } from "@expressots/core/next";
import { UserController } from "./user.controller";

// The repository needs no listing: @provideSingleton() binds it.
export const UserModule = createModule([UserController]);
