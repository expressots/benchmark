import { serve } from "expressots-v5-decorators";
import { app } from "./app";

void serve(app, { port: Number(process.env.PORT) || 3000 });
