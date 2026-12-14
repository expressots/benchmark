/** Who is calling: "admin", "user", or undefined for an anonymous caller. */
export function roleOf(header: string | null | undefined): "admin" | "user" | undefined {
    if (!header || !header.startsWith("Bearer ")) return undefined;
    const token = header.slice("Bearer ".length);
    if (token === process.env.ADMIN_TOKEN) return "admin";
    if (token === process.env.USER_TOKEN) return "user";
    return undefined;
}
