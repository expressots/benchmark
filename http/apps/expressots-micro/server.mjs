import { micro } from "@expressots/adapter-express";

const app = micro({ showBanner: false });

app.get("/hello", () => ({ message: "Hello, world" }));

await app.listen(Number(process.env.PORT));
