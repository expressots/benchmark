// Hidden check. It lives outside the workspace, so the agent never sees it.
// `request(method, path, body)` talks to the started application.

function expect(condition, message) {
    if (!condition) throw new Error(message);
}

const created = (status) => status === 200 || status === 201;

export default async function check({ request }) {
    const made = await request("POST", "/api/users", { name: "Ada", email: "ada@example.com" });
    expect(created(made.status), `POST /api/users answered ${made.status}`);
    expect(made.body.name === "Ada", "the created user does not carry the name that was sent");
    expect(made.body.email === "ada@example.com", "the created user does not carry the email that was sent");
}
