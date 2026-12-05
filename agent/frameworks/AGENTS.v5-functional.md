# Agent instructions

ExpressoTS v5 preview, functional style, on the `@expressots/micro` runtime.
TypeScript; routes and the application are values, no decorators.

## Entry points

- `src/main.ts`: `serve(app, { port })` from `expressots-v5-functional`.
- `src/app.ts`: `createApp({ prefix: "/api", deps, routes: [...] })`. Every
  route the application serves is in `routes`.
- `src/deps.ts`: `deps`, the object of everything routes depend on (services,
  stores, configuration), created once; `Deps` its type; `route`, made by
  `router<Deps>()`, whose handlers receive `deps` typed.
- Routes: `route.get/post/put/patch/delete(path, { ...schemas, handler })` in
  `src/<feature>/<feature>.routes.ts`. Services are plain classes in
  `src/<feature>/<feature>.service.ts`.

## Commands

- `npm run dev`: dev server with reload (tsx).
- `npm run build` / `npm run prod`: compile to `dist/` and run it.
- `npm test`: Jest; tests call `app.handler(new Request(url, init))` and read
  the `Response`.

## Writing a route

```ts
import { z } from "zod";
import { HttpError } from "expressots-v5-functional";
import { route } from "../deps";

export const getUser = route.get("/users/:id", {
  params: z.object({ id: z.coerce.number().int() }),
  handler: ({ params, deps }) => {
    const user = deps.users.find(params.id);
    if (!user) throw new HttpError(404, `User ${params.id} not found`);
    return user;
  },
});
```

- The handler receives `{ body, params, query, deps, request }`. `body`,
  `params` and `query` are validated by the route's `body`, `params` and
  `query` schemas (zod), and their types come from the schemas. A request that
  breaks a schema is answered with 400 before the handler runs.
- What the handler returns is the response: a value as JSON with status 200,
  or the route's `status` (`status: 201`); a `Response` as it is; `undefined`
  as 204.
- Headers: `request.headers.get("x-name")`.
- Add the route to `routes` in `src/app.ts`, or it is not served.
- A new dependency: add it to `deps` in `src/deps.ts`; every handler then sees
  it on `deps`, typed.
- Middleware: `middleware: [(request, ctx, next) => ...]` on a route, or on
  `createApp` for every request. Return a `Response` to answer, or `next()` to
  go on.
- Configuration comes from `process.env`.

## Errors

Every error is answered as `application/problem+json` with an `errorCode`.
Throw `new HttpError(status, message)` for a failure you expect; its status
and message are sent.

| Code    | What happened                                         | Fix                                          |
| ------- | ----------------------------------------------------- | -------------------------------------------- |
| EXP2002 | A handler threw an error that nothing caught          | Fix the error named in the response's `detail` |
| EXP2003 | No route matches the request's method and path        | Check the path, the method, the prefix, and that the route is in `routes` |
| EXP3003 | A value in the request broke a rule of its schema     | Read `details.errors` in the response        |

Three mistakes to avoid:

- A route that is not in `routes` in `src/app.ts` answers 404 (EXP2003).
- Give a route a `body` schema rather than casting `body`: without one, `body`
  is `unknown` and nothing is checked.
- Path parameters and query values arrive as strings. Use `z.coerce.number()`
  in the `params` or `query` schema for a number.
