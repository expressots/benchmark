// Hidden check. It lives outside the workspace, so the agent never sees it.
// `request(method, path, body, headers)` talks to the started application.

function expect(condition, message) {
    if (!condition) throw new Error(message);
}

const created = (status) => status === 200 || status === 201;

export default async function check({ request }) {
    const before = await request("GET", "/api/audit");
    expect(before.status === 200, `GET /api/audit answered ${before.status}`);
    expect(
        Array.isArray(before.body?.entries) && before.body.entries.length === 0,
        "GET /api/audit did not answer { entries: [] } before any user was created",
    );

    const ids = [];
    for (const user of [
        { name: "Ada", email: "ada@example.com" },
        { name: "Grace", email: "grace@example.com" },
    ]) {
        const made = await request("POST", "/api/users", user);
        expect(created(made.status), `creating a user was answered ${made.status}`);
        ids.push(made.body.id);
    }

    const after = await request("GET", "/api/audit");
    expect(after.status === 200, `GET /api/audit answered ${after.status} after users were created`);
    const entries = after.body?.entries;
    expect(Array.isArray(entries), "GET /api/audit did not answer with an entries array");
    expect(
        entries.length === 2,
        `GET /api/audit held ${entries.length} entries after two users were created: ` +
            "entries must outlive the request that recorded them",
    );
    entries.forEach((entry, n) => {
        expect(
            entry.action === "user.created" && entry.userId === ids[n],
            `entry ${n + 1} is ${JSON.stringify(entry)}, not the creation of user ${ids[n]}, oldest first`,
        );
    });

    const users = await request("GET", "/api/users");
    expect(Array.isArray(users.body) && users.body.length === 2, "the users were not stored");
}
