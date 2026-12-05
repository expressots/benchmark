# v5 prototypes

Three prototypes of the ExpressoTS v5 API, built to decide between them with measurements instead of opinions (decision D1 in the [roadmap](https://github.com/expressots/expressots/wiki/Roadmap#decisions)). They are not framework releases: each is the smallest API that lets an agent build the benchmark's tasks, 160 to 300 lines on the `@expressots/micro` runtime.

| Prototype | Style |
| --- | --- |
| [`v5-decorators`](v5-decorators/src/index.ts) | Decorator-first on TypeScript's legacy decorators (`experimentalDecorators`), the closest to v4: `@Controller`, `@Get/@Post/...` with schemas in the route options, `@Body/@Param/@Query/@Header` on parameters, `@Injectable`, `@Module`, and `@Inject(Type)` on every constructor parameter |
| [`v5-decorators-standard`](v5-decorators-standard/src/index.ts) | Decorator-first on standard (TC39) decorators, with no compiler flag. The standard has no parameter decorators, so a route method receives one object, `{ body, params, query, request }`, and the route decorator checks its type against the route's schemas. Dependencies come from `inject(Type)` in a field |
| [`v5-functional`](v5-functional/src/index.ts) | Functional-first: a route is a value made with `route.get/post/...(path, { schemas, handler })`, the handler's argument types come from the schemas, and the application is a value of routes and dependencies |

The two decorator prototypes rely on no emitted type metadata, create controllers and providers once, and stop the start on a wiring mistake with a message naming the class. All three validate with any [Standard Schema](https://standardschema.dev) library (zod in the tasks), answer errors with the framework's problem documents and codes, and are served by `@expressots/micro/node`. So the only difference an agent meets is the API.

The benchmark installs each as a framework (its folder name, in [`frameworks.json`](../frameworks/frameworks.json)), with its own starting project (`agent/base-<name>`) and its own `AGENTS.md`, and runs the same build tasks and the same hidden checks against them and against ExpressoTS 4.5.0.

## The same feature in four styles

The `build-orders` task: `POST /api/orders` with a validated body and a 422 for an unknown user, `GET /api/orders/:id`, and `GET /api/orders?userId=`. These are the tasks' reference solutions, trimmed to the routes.

**v4 today** ([full solution](../tasks/build-orders/solution)). Written with manual validation so it holds on every 4.x version; from 4.4.0, `@validatedBody(schema)` with a zod schema can replace it.

```ts
@controller("/orders")
export class OrderController {
    constructor(
        @inject(OrderService) private readonly orders: OrderService,
        @inject(UserService) private readonly users: UserService,
    ) {}

    @Post("/")
    @Http(201)
    create(@body() payload: unknown, @response() res: Response): Order | Response {
        if (!isValidOrder(payload)) return res.status(400).json({ message: "Invalid order" });
        if (!this.users.find(payload.userId)) return res.status(422).json({ message: `No user has id ${payload.userId}` });
        return this.orders.create(payload.userId, payload.items);
    }

    @Get("/")
    list(@query("userId") userId: string | undefined): Order[] {
        return this.orders.list(userId === undefined ? undefined : Number(userId));
    }

    @Get("/:id")
    get(@param("id") id: string, @response() res: Response): Order | Response {
        return this.orders.find(Number(id)) ?? res.status(404).json({ message: `No order has id ${id}` });
    }
}
// app.module.ts: CreateModule([UserController, OrderController])
```

**v5 decorators, legacy** ([full solution](../tasks/build-orders/solution.v5-decorators)):

```ts
@Controller("/orders")
export class OrderController {
    constructor(
        @Inject(OrderService) private readonly orders: OrderService,
        @Inject(UserService) private readonly users: UserService,
    ) {}

    @Post("/", { body: CreateOrder, status: 201 })
    create(@Body() body: z.infer<typeof CreateOrder>): Order {
        if (!this.users.find(body.userId)) throw new HttpError(422, `No user has id ${body.userId}`);
        return this.orders.create(body.userId, body.items);
    }

    @Get("/", { query: OrderQuery })
    list(@Query("userId") userId: number | undefined): Order[] {
        return this.orders.list(userId);
    }

    @Get("/:id", { params: OrderParams })
    get(@Param("id") id: number): Order {
        const order = this.orders.find(id);
        if (!order) throw new HttpError(404, `No order has id ${id}`);
        return order;
    }
}
// app.module.ts: @Module({ controllers: [UserController, OrderController], providers: [UserService, OrderService] })
```

**v5 decorators, standard** ([full solution](../tasks/build-orders/solution.v5-decorators-standard)):

```ts
@Controller("/orders")
export class OrderController {
    private readonly orders = inject(OrderService);
    private readonly users = inject(UserService);

    @Post("/", { body: CreateOrder, status: 201 })
    create({ body }: { body: z.infer<typeof CreateOrder> }): Order {
        if (!this.users.find(body.userId)) throw new HttpError(422, `No user has id ${body.userId}`);
        return this.orders.create(body.userId, body.items);
    }

    @Get("/", { query: OrderQuery })
    list({ query }: { query: z.infer<typeof OrderQuery> }): Order[] {
        return this.orders.list(query.userId);
    }

    @Get("/:id", { params: OrderParams })
    get({ params }: { params: z.infer<typeof OrderParams> }): Order {
        const order = this.orders.find(params.id);
        if (!order) throw new HttpError(404, `No order has id ${params.id}`);
        return order;
    }
}
// app.module.ts: @Module({ controllers: [UserController, OrderController], providers: [UserService, OrderService] })
```

**v5 functional** ([full solution](../tasks/build-orders/solution.v5-functional)):

```ts
export const createOrder = route.post("/orders", {
    body: CreateOrder,
    status: 201,
    handler: ({ body, deps }) => {
        if (!deps.users.find(body.userId)) throw new HttpError(422, `No user has id ${body.userId}`);
        return deps.orders.create(body.userId, body.items);
    },
});

export const listOrders = route.get("/orders", {
    query: OrderQuery,
    handler: ({ query, deps }) => deps.orders.list(query.userId),
});

export const getOrder = route.get("/orders/:id", {
    params: OrderParams,
    handler: ({ params, deps }) => {
        const order = deps.orders.find(params.id);
        if (!order) throw new HttpError(404, `No order has id ${params.id}`);
        return order;
    },
});
// deps.ts: export const deps = { users: new UserService(), orders: new OrderService() }
// app.ts:  routes: [listUsers, createUser, createOrder, listOrders, getOrder]
```

The schemas are the same in the three v5 styles:

```ts
const CreateOrder = z.object({
    userId: z.number(),
    items: z.array(z.object({ sku: z.string().min(1), quantity: z.number().int().min(1).max(99) })).min(1).max(20),
});
const OrderParams = z.object({ id: z.coerce.number().int() });
const OrderQuery = z.object({ userId: z.coerce.number().int().optional() });
```

## What the compiler catches

Three mistakes, each a way for unvalidated input to reach code that trusts its type. Checked with `tsc --strict` against each prototype:

| Mistake | v5 decorators, legacy | v5 decorators, standard | v5 functional |
| --- | --- | --- | --- |
| A body typed in the handler, but the route has no `body` schema | compiles | does not compile | does not compile: `body` is `unknown` |
| A handler type that disagrees with the route's schema | compiles | does not compile | does not compile; unannotated, the type comes from the schema |
| A path parameter typed as a number, with no `params` schema | compiles; the value is a string | does not compile | does not compile |

In the legacy style the parameter's type is an annotation that nothing checks against the schema. A standard method decorator is checked against the method it decorates, so the route decorator can require the handler to accept what the schemas produce. The standard style's message reads "Unable to resolve signature of method decorator", followed by the two types that disagree.

Running the source: Node runs TypeScript by removing its types, and decorators are not types, so neither decorator style runs without a compiler or a loader such as tsx. The functional style does.

## What differs otherwise

- **Wiring.** Both decorator styles list a controller and its services in a module. The legacy style needs `@Inject(Type)` on every constructor parameter; the standard style asks in fields, `inject(Type)`, as Angular does. Either way a mistake stops the start. The functional style lists routes in `routes` and services in `deps`; a missing dependency is a type error.
- **Familiarity.** The legacy decorator style is close to NestJS and to ExpressoTS v4; the standard decorator style is close to Angular's `inject()`; the functional style is close to Hono, Fastify and Elysia.
- **Speed.** None. [`speed/run.ts`](speed/run.ts) measures the three on three routes next to `@expressots/micro` with the validation written by hand: a plain route, a path parameter converted by a schema, and a validated JSON body. All three were within 3% of it on every route ([5 December 2026](speed/results/2026-12-05T0132Z.json): about 16,000 requests a second on the first two, 10,400 to 10,700 with the body, p99 9 to 14 ms; three rounds of 10 seconds, 100 connections). Each style does its work once at start, so a request costs the same.

## What agents did with them

[5 December 2026](../results/2026-12-05-d1-prototypes.md): Claude Code and Codex built the four build tasks three times on each prototype and on ExpressoTS 4.5.0. All 96 runs passed. On every prototype both agents used far fewer tokens than on 4.5.0 (Claude 39–51% fewer, Codex 60–63%), partly because a prototype is much smaller than v4. Between the three v5 styles the differences were small and the two agents ranked them differently: the API's style is not what moves an agent's cost.
