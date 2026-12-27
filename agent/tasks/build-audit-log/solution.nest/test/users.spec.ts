import "reflect-metadata";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Test } from "@nestjs/testing";
import { AuditLog } from "../src/audit/audit-log";
import { UserController } from "../src/users/user.controller";
import { UserService } from "../src/users/user.service";

describe("users", () => {
    it("lists users", async () => {
        const module = await Test.createTestingModule({
            controllers: [UserController],
            providers: [UserService, AuditLog],
        }).compile();

        assert.ok(Array.isArray(module.get(UserController).list()));
    });
});
