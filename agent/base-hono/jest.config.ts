import type { Config } from "jest";

// Hono 5 ships as ES modules only. Jest loads CommonJS, so ts-jest
// also transpiles it.
const config: Config = {
    testEnvironment: "node",
    rootDir: ".",
    testMatch: ["<rootDir>/test/**/*.spec.ts"],
    modulePathIgnorePatterns: ["<rootDir>/dist"],
    transform: {
        "^.+\\.(t|j)s$": ["ts-jest", { tsconfig: { allowJs: true }, diagnostics: { ignoreCodes: ["TS151001"] } }],
    },
    transformIgnorePatterns: ["/node_modules/(?!(hono|@hono)/)"],
};

export default config;
