import { inject, provideSingleton } from "@expressots/core/next";
import { AuditLog } from "../audit/audit-log";
import type { CreateUserRequestDTO } from "./user.dto";
import { UserRepository, type User } from "./user.repository";

/** A use case, because it does more than one thing: it stores, then records. */
@provideSingleton()
export class CreateUserUseCase {
    private readonly users = inject(UserRepository);
    private readonly audit = inject(AuditLog);

    execute({ name, email }: CreateUserRequestDTO): User {
        const user = this.users.add({ name, email });
        this.audit.record({ action: "user.created", userId: user.id });
        return user;
    }
}
