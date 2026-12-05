import { Body, Controller, createApp, Get, Inject, Injectable, Module, Param, Post, serve } from "expressots-v5-decorators";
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
    constructor(@Inject(Store) private readonly store: Store) {}

    @Get("/hello")
    hello() {
        return { message: "Hello, world" };
    }

    @Get("/users/:id", { params: UserParams })
    user(@Param("id") id: number) {
        return this.store.user(id);
    }

    @Post("/orders", { body: CreateOrder, status: 201 })
    order(@Body() body: CreateOrder) {
        return this.store.order(body);
    }
}

@Module({ controllers: [SpeedController], providers: [Store] })
class AppModule {}

serve(createApp(AppModule), { port: Number(process.env.PORT) });
