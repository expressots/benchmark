import type { Config } from "jest";

const config: Config = {
    preset: "ts-jest",
    testEnvironment: "node",
    rootDir: ".",
    testMatch: ["<rootDir>/test/**/*.spec.ts"],
    modulePathIgnorePatterns: ["<rootDir>/dist"],
};

export default config;
