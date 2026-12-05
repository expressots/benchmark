import { createApp, router, serve } from "expressots-v5-functional";
import { z } from "zod";

const UserParams = z.object({ id: z.coerce.number().int() });
const CreateOrder = z.object({
    userId: z.number(),
    items: z.array(z.object({ sku: z.string().min(1), quantity: z.number().int().min(1).max(99) })).min(1).max(20),
});

class Store {
    next = 1;
    user(id) {
        return { id, name: "Ada" };
    }
    order(body) {
        return { id: this.next++, ...body, itemCount: body.items.length };
    }
}

const deps = { store: new Store() };
const route = router();

const routes = [
    route.get("/hello", { handler: () => ({ message: "Hello, world" }) }),
    route.get("/users/:id", { params: UserParams, handler: ({ params, deps }) => deps.store.user(params.id) }),
    route.post("/orders", { body: CreateOrder, status: 201, handler: ({ body, deps }) => deps.store.order(body) }),
];

serve(createApp({ deps, routes }), { port: Number(process.env.PORT) });
