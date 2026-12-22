import { serve } from "@expressots/micro/node";
import { app } from "./app";

void serve(app, { port: Number(process.env.PORT) || 3000 });
