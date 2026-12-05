import { Injectable } from "expressots-v5-decorators";

export interface User {
    id: number;
    name: string;
    email: string;
}

@Injectable()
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
