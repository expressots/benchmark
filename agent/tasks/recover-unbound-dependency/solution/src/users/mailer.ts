import { provideSingleton } from "@expressots/core";

/** Sends the welcome message to a new user. */
@provideSingleton(Mailer)
export class Mailer {
    sendWelcome(to: string): string {
        return `welcome sent to ${to}`;
    }
}
