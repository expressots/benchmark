# Agent instructions

ExpressoTS v5 preview, decorator style on standard (TC39) decorators, on the
`@expressots/micro` runtime. TypeScript without `experimentalDecorators`;
controllers, injectable services and modules.

## Entry points

- `src/main.ts`: `serve(app, { port })` from `expressots-v5-decorators-standard`.
- `src/app.ts`: `createApp(AppModule, { prefix: "/api" })`.
- `src/app.module.ts`: `@Module({ controllers: [...], providers: [...] })`.
  Every controller and every injectable class the application uses is listed
  here, or in a module listed in `imports`.
- Controllers: `@Controller(prefix)` classes in
  `src/<feature>/<feature>.controller.ts`, with `@Get/@Post/@Put/@Patch/@Delete`
  methods. Services: `@Injectable()` classes in
  `src/<feature>/<feature>.service.ts`.

## Commands

- `npm run dev`: dev server with reload (tsx).
- `npm run build` / `npm run prod`: compile to `dist/` and run it.
- `npm test`: Jest; tests call `app.handler(new Request(url, init))` and read
  the `Response`.

## Writing a route

```ts
import { z } from "zod";
import { Controller, Get, HttpError, inject } from "expressots-v5-decorators-standard";
import { UserService } from "./user.service";

const UserParams = z.object({ id: z.coerce.number().int() });

@Controller("/users")
export class UserController {
  private readonly users = inject(UserService);

  @Get("/:id", { params: UserParams })
  get({ params }: { params: z.infer<typeof UserParams> }) {
    const user = this.users.find(params.id);
    if (!user) throw new HttpError(404, `User ${params.id} not found`);
    return user;
  }
}
```

- A route method receives one object, `{ body, params, query, request }`; take
  the parts you need and type them. Route options `{ body, params, query }`
  take zod schemas. A request that breaks one is answered with 400 before the
  method runs.
- The route decorator checks the method's parameter type against its schemas.
  Without a `body` schema, `body` is `unknown`; without `params` or `query`
  schemas, their values are strings. A type that disagrees fails to compile
  with "Unable to resolve signature of method decorator": give the route the
  schema, or fix the type.
- Headers: `request.headers.get("x-name")`.
- What the method returns is the response: a value as JSON with status 200,
  or the route's `status` (`{ status: 201 }`); a `Response` as it is;
  `undefined` as 204.
- Dependencies: a field, `private readonly users = inject(UserService);`, with
  `UserService` in a module's `providers` and `@Injectable()` on its class.
  Constructors take no parameters. Providers and controllers are created once.
  A value: `providers: [{ provide: "API_KEY", useValue: process.env.API_KEY }]`,
  then `inject<string>("API_KEY")`.
- Middleware: `{ middleware: [(request, ctx, next) => ...] }` in the route
  options, or `createApp(AppModule, { middleware: [...] })` for every request.
  Return a `Response` to answer, or `next()` to go on.

## Errors

Every error is answered as `application/problem+json` with an `errorCode`.
Throw `new HttpError(status, message)` for a failure you expect; its status
and message are sent. A wiring mistake stops the start with a message naming
the class: a constructor with parameters, a dependency no module provides, a
provider without `@Injectable()`, a controller without `@Controller()`,
`inject()` called outside a field or constructor.

| Code    | What happened                                         | Fix                                          |
| ------- | ----------------------------------------------------- | -------------------------------------------- |
| EXP2002 | A method threw an error that nothing caught           | Fix the error named in the response's `detail` |
| EXP2003 | No route matches the request's method and path        | Check the path, the method, the prefix, and that the controller is in a module |
| EXP3003 | A value in the request broke a rule of its schema     | Read `details.errors` in the response        |

Three mistakes to avoid:

- A controller missing from every module answers 404 (EXP2003); a service
  missing from `providers` stops the start.
- `inject()` works only while a class is created: in a field or the
  constructor, not inside a method.
- Path parameters and query values arrive as strings. Use `z.coerce.number()`
  in the route's `params` or `query` schema for a number.
