import { Controller, createApp, Get, inject, Injectable, Module, Post, serve } from "expressots-v5-decorators-standard";
import { z } from "zod";

const UserParams = z.object({ id: z.coerce.number().int() });
const CreateOrder = z.object({
    userId: z.number(),
    items: z.array(z.object({ sku: z.string().min(1), quantity: z.number().int().min(1).max(99) })).min(1).max(20),
});
type CreateOrder = z.infer<typeof CreateOrder>;

@Injectable()
class Store {
    private next = 1;
    user(id: number) {
        return { id, name: "Ada" };
    }
    order(body: CreateOrder) {
        return { id: this.next++, ...body, itemCount: body.items.length };
    }
}

@Controller()
class SpeedController {
    private readonly store = inject(Store);

    @Get("/hello")
    hello() {
        return { message: "Hello, world" };
    }

    @Get("/users/:id", { params: UserParams })
    user({ params }: { params: z.infer<typeof UserParams> }) {
        return this.store.user(params.id);
    }

    @Post("/orders", { body: CreateOrder, status: 201 })
    order({ body }: { body: CreateOrder }) {
        return this.store.order(body);
    }
}

@Module({ controllers: [SpeedController], providers: [Store] })
class AppModule {}

serve(createApp(AppModule), { port: Number(process.env.PORT) });
