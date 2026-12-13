# Agent instructions

Express 5 application in TypeScript. Routers per feature, plain classes for
services, zod installed for validation.

## Entry points

- `src/main.ts`: `app.listen(port)`, port from `PORT`.
- `src/app.ts`: `const app = express()`, `app.use(express.json())`, then one
  router per feature mounted under `/api`: `app.use("/api/users", usersRouter)`.
- Routers: `src/<feature>/<feature>.router.ts`, an `express.Router()` with
  `router.get/post/put/patch/delete(path, handler)`.
- Services: `src/<feature>/<feature>.service.ts`, a class plus one shared
  instance exported next to it (`export const userService = new UserService()`).
  Import that instance wherever the service is needed, so state is kept for as
  long as the process runs.

## Commands

- `npm run dev`: dev server with reload (tsx).
- `npm run build` / `npm run prod`: compile to `dist/` and run it.
- `npm test`: Jest; tests start the app on a free port (`app.listen(0)`) and
  call it with `fetch`.

## Writing a route

```ts
import { Router } from "express";
import { z } from "zod";
import { userService } from "./user.service";

const UserParams = z.object({ id: z.coerce.number().int() });

export const usersRouter = Router();

usersRouter.get("/:id", (req, res) => {
  const params = UserParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ message: "Invalid id", errors: params.error.issues });
    return;
  }
  const user = userService.find(params.data.id);
  if (!user) {
    res.status(404).json({ message: `User ${params.data.id} not found` });
    return;
  }
  res.json(user);
});
```

- `req.body` is the parsed JSON body (from `express.json()` in `src/app.ts`);
  without a schema it is untyped and unchecked. Validate it with a zod schema
  and `safeParse`, and answer 400 when it fails.
- `req.params` and `req.query` values are strings. Use `z.coerce.number()` in
  a schema, or convert them yourself, for a number.
- Headers: `req.get("x-name")` or `req.headers["x-name"]`.
- Answer with `res.status(code).json(value)`; `res.json(value)` is 200.
  Return after answering, so the handler does not answer twice.
- Middleware for one route goes before its handler:
  `router.post("/", requireKey, handler)`, where
  `requireKey(req, res, next)` either answers or calls `next()`.
- Environment variables: `process.env.NAME`.

## Errors

Express 5 passes an error thrown in a handler, or a rejected promise, to the
error handler. Its default answer is an HTML page with status 500, and the
stack trace outside production. For a failure you expect, answer it yourself
with a status and a JSON body. For JSON answers to unexpected errors, add an
error handler last in `src/app.ts`:

```ts
app.use((error: unknown, req: Request, res: Response, next: NextFunction) => {
  res.status(500).json({ message: "Internal error" });
});
```

A request whose JSON body cannot be parsed is answered with 400 by
`express.json()`. A path no route matches is answered with 404 and an HTML body.

Three mistakes to avoid:

- `express.json()` must run before the routers, or `req.body` is `undefined`.
- Mount a new router in `src/app.ts`, or its routes answer 404.
- A more specific path (`/users/search`) must be registered before a
  parameter path (`/users/:id`) on the same router, or the parameter route
  takes the request.
