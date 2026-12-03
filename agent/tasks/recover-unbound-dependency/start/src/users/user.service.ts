import { inject, provideSingleton } from "@expressots/core";
import { Mailer } from "./mailer";

export interface User {
    id: number;
    name: string;
    email: string;
    welcome: string;
}

@provideSingleton(UserService)
export class UserService {
    private readonly users: User[] = [];

    constructor(@inject(Mailer) private readonly mailer: Mailer) {}

    list(): User[] {
        return this.users;
    }

    create(name: string, email: string): User {
        const user = {
            id: this.users.length + 1,
            name,
            email,
            welcome: this.mailer.sendWelcome(email),
        };
        this.users.push(user);
        return user;
    }
}
