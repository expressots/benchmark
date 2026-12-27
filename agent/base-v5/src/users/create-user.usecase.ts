import { inject, provideSingleton } from "@expressots/core/next";
import type { CreateUserRequestDTO } from "./user.dto";
import type { User } from "./user.entity";
import { UserRepository } from "./user.repository";

@provideSingleton()
export class CreateUserUseCase {
    private readonly users = inject(UserRepository);

    execute({ name, email }: CreateUserRequestDTO): User {
        return this.users.add({ name, email });
    }
}
