import { provideSingleton } from "@expressots/core/next";

export interface User {
    id: number;
    name: string;
    email: string;
}

/** Users, kept in memory once per application, so they last between requests. */
@provideSingleton()
export class UserRepository {
    private readonly users = new Map<number, User>();
    private nextId = 1;

    list(): User[] {
        return [...this.users.values()];
    }

    add(fields: Omit<User, "id">): User {
        const user = { id: this.nextId++, ...fields };
        this.users.set(user.id, user);
        return user;
    }

    update(id: number, changes: Partial<Omit<User, "id">>): User | undefined {
        const user = this.users.get(id);
        return user && Object.assign(user, changes);
    }
}
