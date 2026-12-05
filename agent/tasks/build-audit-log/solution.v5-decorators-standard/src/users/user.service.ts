import { inject, Injectable } from "expressots-v5-decorators-standard";
import { AuditLog } from "../audit/audit-log";

export interface User {
    id: number;
    name: string;
    email: string;
}

@Injectable()
export class UserService {
    private readonly users: User[] = [];
    private readonly audit = inject(AuditLog);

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
