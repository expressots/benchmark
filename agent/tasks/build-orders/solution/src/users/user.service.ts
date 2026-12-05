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

    find(id: number): User | undefined {
        return this.users.find((user) => user.id === id);
    }

    create(name: string, email: string): User {
        const user = { id: this.users.length + 1, name, email };
        this.users.push(user);
        return user;
    }
}
