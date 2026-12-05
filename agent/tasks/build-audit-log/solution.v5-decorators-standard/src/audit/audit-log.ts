import { Injectable } from "expressots-v5-decorators-standard";

export interface AuditEntry {
    action: string;
    userId: number;
}

@Injectable()
export class AuditLog {
    private readonly entries: AuditEntry[] = [];

    record(entry: AuditEntry): void {
        this.entries.push(entry);
    }

    list(): AuditEntry[] {
        return this.entries;
    }
}
