// Read by the expressots CLI. preview: "v5" makes `expressots generate`,
// `check` and `inspect` work with the v5 API.
const config = {
    entryPoint: "main",
    sourceRoot: "src",
    scaffoldPattern: "kebab-case",
    opinionated: true,
    preview: "v5",
} as const;

export default config;
