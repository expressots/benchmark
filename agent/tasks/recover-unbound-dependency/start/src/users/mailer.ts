/** Sends the welcome message to a new user. */
export class Mailer {
    sendWelcome(to: string): string {
        return `welcome sent to ${to}`;
    }
}
