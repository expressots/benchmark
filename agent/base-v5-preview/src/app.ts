import { createApp } from "@expressots/core/next";
import { UserModule } from "./users/user.module";

export const app = createApp([UserModule], { prefix: "/api" });
