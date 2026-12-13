# Agent instructions

Hono 5 application on Node (`@hono/node-server`), in TypeScript. Route groups
per feature, plain classes for services, zod with `@hono/zod-validator` for
validation.

## Entry points

- `src/main.ts`: `serve({ fetch: app.fetch, port })` from `@hono/node-server`,
  port from `PORT`.
- `src/app.ts`: `const app = new Hono().basePath("/api")`, then one group per
  feature: `app.route("/users", users)`.
- Route groups: `src/<feature>/<feature>.routes.ts`, a `new Hono()` with
  `.get/.post/.put/.patch/.delete(path, ...handlers)`.
- Services: `src/<feature>/<feature>.service.ts`, a class plus one shared
  instance exported next to it (`export const userService = new UserService()`).
  Import that instance wherever the service is needed, so state is kept for as
  long as the process runs.

## Commands

- `npm run dev`: dev server with reload (tsx).
- `npm run build` / `npm run prod`: compile to `dist/` and run it.
- `npm test`: Jest; tests call `app.request(path, init)` and read the
  `Response`, with no server.

## Writing a route

```ts
import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { userService } from "./user.service";

const UserParams = z.object({ id: z.coerce.number().int() });

export const users = new Hono();

users.get("/:id", zValidator("param", UserParams), (c) => {
  const { id } = c.req.valid("param");
  const user = userService.find(id);
  if (!user) return c.json({ message: `User ${id} not found` }, 404);
  return c.json(user);
});
```

- Validate with `zValidator(target, schema)` before the handler, where target
  is `"json"`, `"param"`, `"query"` or `"header"`, and read the result with
  `c.req.valid(target)`, typed from the schema. A request that breaks the
  schema is answered with 400 and a JSON body before the handler runs.
- Without a validator, `await c.req.json()` is the body, unchecked;
  `c.req.param("id")` and `c.req.query("name")` are strings.
- Headers: `c.req.header("x-name")`.
- Answer with `c.json(value, status)`; `c.json(value)` is 200.
  `c.body(null, 204)` for no content.
- Middleware for one route goes before its handler:
  `users.post("/", requireKey, handler)`, where
  `requireKey = createMiddleware(async (c, next) => { ...; await next(); })`
  from `hono/factory` either returns a response or calls `next()`.
- Environment variables: `process.env.NAME`.

## Errors

An error thrown in a handler is answered with 500 and the text
`Internal Server Error`. `throw new HTTPException(404, { message })` from
`hono/http-exception` answers with that status and the message as plain text,
not JSON. For a JSON body, return `c.json({ message }, status)`, or set
`app.onError((error, c) => ...)` in `src/app.ts` to answer every error as JSON.
A path no route matches is answered with 404 and the text `404 Not Found`.

Three mistakes to avoid:

- Mount a new route group in `src/app.ts` with `app.route(...)`, or its
  routes answer 404.
- Read a validated value with `c.req.valid(target)`, not `c.req.json()`: the
  second reads the raw body again, unchecked.
- `HTTPException` answers plain text. When the client expects JSON, answer
  with `c.json(...)`.
