import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsInt, IsNumber, IsString, Max, Min, MinLength, ValidateNested } from "class-validator";

export class OrderItemDto {
    @IsString()
    @MinLength(1)
    sku: string;

    @IsInt()
    @Min(1)
    @Max(99)
    quantity: number;
}

export class CreateOrderDto {
    @IsNumber()
    userId: number;

    @IsArray()
    @ArrayMinSize(1)
    @ArrayMaxSize(20)
    @ValidateNested({ each: true })
    @Type(() => OrderItemDto)
    items: OrderItemDto[];
}
