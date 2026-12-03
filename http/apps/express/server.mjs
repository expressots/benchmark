import express from "express";

const app = express();

app.get("/hello", (_req, res) => {
    res.json({ message: "Hello, world" });
});

app.listen(Number(process.env.PORT), "127.0.0.1");
