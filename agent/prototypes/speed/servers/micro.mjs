// The floor: @expressots/micro with the validation written by hand.
import { HttpError, micro } from "@expressots/micro";
import { serve } from "@expressots/micro/node";
import { z } from "zod";

const UserParams = z.object({ id: z.coerce.number().int() });
const CreateOrder = z.object({
    userId: z.number(),
    items: z.array(z.object({ sku: z.string().min(1), quantity: z.number().int().min(1).max(99) })).min(1).max(20),
});

let next = 1;
const app = micro();

app.get("/hello", () => ({ message: "Hello, world" }));

app.get("/users/:id", (request, ctx) => {
    const params = UserParams.safeParse(ctx.params);
    if (!params.success) throw new HttpError(400, "The request path parameters are not valid.");
    return { id: params.data.id, name: "Ada" };
});

app.post("/orders", async (request, ctx) => {
    const body = CreateOrder.safeParse(await ctx.body());
    if (!body.success) throw new HttpError(400, "The request body is not valid.");
    return Response.json({ id: next++, ...body.data, itemCount: body.data.items.length }, { status: 201 });
});

serve(app, { port: Number(process.env.PORT) });
