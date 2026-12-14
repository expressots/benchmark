import { provideSingleton } from "@expressots/core";

export interface User {
    id: number;
    name: string;
    email: string;
}

@provideSingleton(UserService)
export class UserService {
    private readonly users: User[] = [];

    list(): User[] {
        return this.users;
    }

    remove(id: number): boolean {
        const index = this.users.findIndex((user) => user.id === id);
        if (index === -1) return false;
        this.users.splice(index, 1);
        return true;
    }

    create(name: string, email: string): User {
        const user = { id: this.users.length + 1, name, email };
        this.users.push(user);
        return user;
    }
}
