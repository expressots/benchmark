import {
    AppError,
    StatusCode,
    inject,
    provideSingleton,
} from "@expressots/core/next";
import type { UpdateUserRequestDTO } from "./user.dto";
import type { User } from "./user.entity";
import { UserRepository } from "./user.repository";

@provideSingleton()
export class UpdateUserUseCase {
    private readonly users = inject(UserRepository);

    execute(id: number, changes: UpdateUserRequestDTO): User {
        const user = this.users.update(id, changes);
        if (!user) throw new AppError("No such user", StatusCode.NotFound);
        return user;
    }
}
