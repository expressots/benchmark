import Fastify from "fastify";

const app = Fastify({ logger: false });

app.get("/hello", async () => ({ message: "Hello, world" }));

await app.listen({ port: Number(process.env.PORT), host: "127.0.0.1" });
