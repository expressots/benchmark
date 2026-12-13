import { auditLog } from "../audit/audit-log";

export interface User {
    id: number;
    name: string;
    email: string;
}

export class UserService {
    private readonly users: User[] = [];

    list(): User[] {
        return this.users;
    }

    create(name: string, email: string): User {
        const user = { id: this.users.length + 1, name, email };
        this.users.push(user);
        auditLog.record({ action: "user.created", userId: user.id });
        return user;
    }
}

export const userService = new UserService();
