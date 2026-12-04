import { provideSingleton } from "@expressots/core";

export interface AuditEntry {
    action: string;
    userId: number;
}

@provideSingleton(AuditLog)
export class AuditLog {
    private readonly entries: AuditEntry[] = [];

    record(entry: AuditEntry): void {
        this.entries.push(entry);
    }

    list(): AuditEntry[] {
        return this.entries;
    }
}
