import Fastify from "fastify";

const ADA = { name: "Ada" };
const app = Fastify({ logger: false });

// Declared up front, as Fastify asks, so that every request object keeps one shape.
app.decorateRequest("caller", null);

/** The caller, from `Authorization: Bearer <token>`. The same check as in the other servers. */
function requireCaller(request, reply, done) {
    const header = request.headers.authorization ?? "";
    if (!header.startsWith("Bearer ") || header.slice("Bearer ".length) !== process.env.BENCH_TOKEN) {
        reply.code(401).header("WWW-Authenticate", "Bearer").send({ message: "A Bearer token is required" });
        return;
    }
    request.caller = ADA;
    done();
}

/** What a 200 looks like. Fastify's documentation recommends it: the answer is then written by a serializer compiled for it. */
const schema = {
    response: {
        200: {
            type: "object",
            properties: {
                message: { type: "string" },
            },
        },
    },
};

app.get("/hello", { schema }, async () => ({ message: "Hello, world" }));

app.get("/me", { schema, onRequest: requireCaller }, async (request) => ({ message: `Hello, ${request.caller.name}` }));

await app.listen({ port: Number(process.env.PORT), host: "127.0.0.1" });
