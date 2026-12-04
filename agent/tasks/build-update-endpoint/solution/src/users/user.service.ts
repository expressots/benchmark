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

    create(name: string, email: string): User {
        const user = { id: this.users.length + 1, name, email };
        this.users.push(user);
        return user;
    }

    update(id: number, changes: Partial<Pick<User, "name" | "email">>): User | undefined {
        const user = this.users.find((candidate) => candidate.id === id);
        if (user) Object.assign(user, changes);
        return user;
    }
}
