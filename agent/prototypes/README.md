# v5 prototypes

Two prototypes of the ExpressoTS v5 API, built to decide between them with measurements instead of opinions (decision D1 in the [roadmap](https://github.com/expressots/expressots/wiki/Roadmap#decisions)). They are not framework releases: each is the smallest API that lets an agent build the benchmark's tasks, about 200 lines on the `@expressots/micro` runtime.

| Prototype | Style |
| --- | --- |
| [`v5-decorators`](v5-decorators/src/index.ts) | Decorator-first, done the way a v5 would have to be: `@Controller`, `@Get/@Post/...` with schemas in the route options, `@Body/@Param/@Query/@Header`, `@Injectable`, `@Module`, and `@Inject(Type)` on every constructor parameter. Nothing relies on emitted type metadata, controllers and providers are created once, and a wiring mistake stops the start with a message naming the class |
| [`v5-functional`](v5-functional/src/index.ts) | Functional-first: a route is a value made with `route.get/post/...(path, { schemas, handler })`, the handler's argument types come from the schemas, and the application is a value of routes and dependencies |

Both validate with any [Standard Schema](https://standardschema.dev) library (zod in the tasks), answer errors with the framework's problem documents and codes, and are served by `@expressots/micro/node`. So the only difference an agent meets is the API.

The benchmark installs each as a framework (`v5-decorators`, `v5-functional` in [`frameworks.json`](../frameworks/frameworks.json)), with its own starting project ([`base-v5-decorators`](../base-v5-decorators), [`base-v5-functional`](../base-v5-functional)) and its own `AGENTS.md`, and runs the same build tasks and the same hidden checks against them and against ExpressoTS 4.5.0.

## The same feature in three styles

The `build-orders` task: `POST /api/orders` with a validated body and a 422 for an unknown user, `GET /api/orders/:id`, and `GET /api/orders?userId=`. These are the tasks' reference solutions, trimmed to the routes.

**v4 today** ([full solution](../tasks/build-orders/solution)). Written with manual validation so it holds on every 4.x version; on 4.5 `@validatedBody(schema)` can replace it.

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

**v5 decorator-first** ([full solution](../tasks/build-orders/solution.v5-decorators)):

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

**v5 functional-first** ([full solution](../tasks/build-orders/solution.v5-functional)):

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

The schemas are the same in both v5 styles:

```ts
const CreateOrder = z.object({
    userId: z.number(),
    items: z.array(z.object({ sku: z.string().min(1), quantity: z.number().int().min(1).max(99) })).min(1).max(20),
});
const OrderParams = z.object({ id: z.coerce.number().int() });
const OrderQuery = z.object({ userId: z.coerce.number().int().optional() });
```

## What differs, in the code above

- **Where a type comes from.** In the decorator style the schema is in the route options and the parameter's type is written again (`z.infer<typeof CreateOrder>`, `userId: number | undefined`). TypeScript does not connect the two: a wrong annotation compiles, and the runtime value follows the schema. In the functional style `body`, `params` and `query` have the schemas' types, and there is nothing to keep in sync.
- **Wiring.** The decorator style lists a controller and its services in a module, and every constructor parameter carries `@Inject`; a mistake stops the start. The functional style lists routes in `routes` and services in `deps`; a missing dependency is a type error.
- **Familiarity.** The decorator style is close to NestJS, which models have seen often; the functional style is close to Hono, Fastify and Elysia.

Which of these differences matters to an agent is what the benchmark measures.
