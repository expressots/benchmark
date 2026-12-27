import { z } from "zod";

export const CreateOrderRequestSchema = z.object({
    userId: z.number(),
    items: z
        .array(
            z.object({
                sku: z.string().min(1),
                quantity: z.number().int().min(1).max(99),
            }),
        )
        .min(1)
        .max(20),
});
export type CreateOrderRequestDTO = z.infer<typeof CreateOrderRequestSchema>;

export const OrderParamsSchema = z.object({ id: z.coerce.number().int() });
export type OrderParamsDTO = z.infer<typeof OrderParamsSchema>;

export const OrderQuerySchema = z.object({
    userId: z.coerce.number().int().optional(),
});
export type OrderQueryDTO = z.infer<typeof OrderQuerySchema>;
