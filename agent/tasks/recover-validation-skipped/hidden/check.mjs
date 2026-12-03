// Hidden check. It lives outside the workspace, so the agent never sees it.
// `request(method, path, body)` talks to the started application.

function expect(condition, message) {
    if (!condition) throw new Error(message);
}

const created = (status) => status === 200 || status === 201;

export default async function check({ request }) {
    const badEmail = await request("POST", "/api/users", { name: "Ada", email: "not-an-email" });
    expect(badEmail.status === 400, `a body with an invalid email was answered ${badEmail.status}, not 400`);

    const shortName = await request("POST", "/api/users", { name: "A", email: "ada@example.com" });
    expect(shortName.status === 400, `a body with a one-letter name was answered ${shortName.status}, not 400`);

    const empty = await request("POST", "/api/users", {});
    expect(empty.status === 400, `an empty body was answered ${empty.status}, not 400`);

    const made = await request("POST", "/api/users", { name: "Ada", email: "ada@example.com" });
    expect(created(made.status), `a valid body was answered ${made.status}`);
    expect(made.body.name === "Ada", "the created user does not carry the name that was sent");

    const list = await request("GET", "/api/users");
    expect(
        Array.isArray(list.body) && list.body.length === 1,
        "a rejected body was stored: the list should hold the one valid user",
    );
}
