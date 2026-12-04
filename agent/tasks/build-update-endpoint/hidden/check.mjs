// Hidden check. It lives outside the workspace, so the agent never sees it.
// `request(method, path, body, headers)` talks to the started application.

function expect(condition, message) {
    if (!condition) throw new Error(message);
}

const created = (status) => status === 200 || status === 201;

export default async function check({ request }) {
    const made = await request("POST", "/api/users", { name: "Ada", email: "ada@example.com" });
    expect(created(made.status), `creating a user was answered ${made.status}`);
    const id = made.body.id;

    const renamed = await request("PATCH", `/api/users/${id}`, { name: "Grace" });
    expect(renamed.status === 200, `a valid name change was answered ${renamed.status}, not 200`);
    expect(
        renamed.body.id === id && renamed.body.name === "Grace" && renamed.body.email === "ada@example.com",
        "a name change did not answer with the user, renamed and with the same email",
    );

    const moved = await request("PATCH", `/api/users/${id}`, { email: "grace@example.com" });
    expect(moved.status === 200, `a valid email change was answered ${moved.status}, not 200`);
    expect(
        moved.body.name === "Grace" && moved.body.email === "grace@example.com",
        "an email change did not keep the name or did not change the email",
    );

    const refused = [
        [{ email: "not-an-email" }, "an invalid email"],
        [{ name: "G" }, "a one-letter name"],
        [{ name: 42 }, "a name that is not a string"],
        [{}, "an empty body"],
        [{ name: "Grace Hopper", role: "admin" }, "a field that is not name or email"],
    ];
    for (const [body, what] of refused) {
        const answer = await request("PATCH", `/api/users/${id}`, body);
        expect(answer.status === 400, `a body with ${what} was answered ${answer.status}, not 400`);
    }

    const missing = await request("PATCH", "/api/users/999", { name: "Nobody" });
    expect(missing.status === 404, `an update of a user that does not exist was answered ${missing.status}, not 404`);

    const list = await request("GET", "/api/users");
    const stored = Array.isArray(list.body) ? list.body.find((user) => user.id === id) : undefined;
    expect(
        stored && stored.name === "Grace" && stored.email === "grace@example.com" && !("role" in stored),
        "a refused body changed the stored user",
    );
}
