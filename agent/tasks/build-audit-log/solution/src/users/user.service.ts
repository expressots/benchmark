import { inject, provideSingleton } from "@expressots/core";
import { AuditLog } from "../audit/audit-log";

export interface User {
    id: number;
    name: string;
    email: string;
}

@provideSingleton(UserService)
export class UserService {
    private readonly users: User[] = [];

    constructor(@inject(AuditLog) private readonly audit: AuditLog) {}

    list(): User[] {
        return this.users;
    }

    create(name: string, email: string): User {
        const user = { id: this.users.length + 1, name, email };
        this.users.push(user);
        this.audit.record({ action: "user.created", userId: user.id });
        return user;
    }
}
