import { provideSingleton } from "@expressots/core/next";

export interface AuditEntry {
    action: string;
    userId: number;
}

@provideSingleton()
export class AuditLog {
    private readonly entries: AuditEntry[] = [];

    record(entry: AuditEntry): void {
        this.entries.push(entry);
    }

    list(): AuditEntry[] {
        return this.entries;
    }
}
