import express from "express";

const ADA = { name: "Ada" };
const app = express();

/** The caller, from `Authorization: Bearer <token>`. The same check as in the other servers. */
function requireCaller(req, res, next) {
    const header = req.get("authorization") ?? "";
    if (!header.startsWith("Bearer ") || header.slice("Bearer ".length) !== process.env.BENCH_TOKEN) {
        res.status(401).set("WWW-Authenticate", "Bearer").json({ message: "A Bearer token is required" });
        return;
    }
    res.locals.caller = ADA;
    next();
}

app.get("/hello", (_req, res) => {
    res.json({ message: "Hello, world" });
});

app.get("/me", requireCaller, (_req, res) => {
    res.json({ message: `Hello, ${res.locals.caller.name}` });
});

app.listen(Number(process.env.PORT), "127.0.0.1");
