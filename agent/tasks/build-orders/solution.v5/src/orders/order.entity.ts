export interface OrderItem {
    sku: string;
    quantity: number;
}

export interface Order {
    id: number;
    userId: number;
    items: OrderItem[];
    itemCount: number;
}
