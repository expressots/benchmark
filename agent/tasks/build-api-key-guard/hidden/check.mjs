// Hidden check. It lives outside the workspace, so the agent never sees it.
// `request(method, path, body, headers)` talks to the started application,
// which was started with `env`, the API_KEY in this task's task.json.

function expect(condition, message) {
    if (!condition) throw new Error(message);
}

const created = (status) => status === 200 || status === 201;
const json = (answer) => answer.contentType.endsWith("json") && typeof answer.body === "object";
const ada = { name: "Ada", email: "ada@example.com" };

export default async function check({ request, env }) {
    const KEY = env.API_KEY;
    const open = await request("GET", "/api/users");
    expect(open.status === 200, `GET /api/users without a key answered ${open.status}, not 200`);

    const anonymous = await request("POST", "/api/users", ada);
    expect(anonymous.status === 401, `POST /api/users without a key was answered ${anonymous.status}, not 401`);
    expect(json(anonymous), `the 401 answer is ${anonymous.contentType || "untyped"}, not a JSON body`);

    const wrong = await request("POST", "/api/users", ada, { "x-api-key": "not-the-key" });
    expect(wrong.status === 403, `POST /api/users with a wrong key was answered ${wrong.status}, not 403`);
    expect(json(wrong), `the 403 answer is ${wrong.contentType || "untyped"}, not a JSON body`);

    const none = await request("GET", "/api/users");
    expect(
        Array.isArray(none.body) && none.body.length === 0,
        "a request that was refused still created a user",
    );

    const allowed = await request("POST", "/api/users", ada, { "x-api-key": KEY });
    expect(created(allowed.status), `POST /api/users with the key was answered ${allowed.status}`);
    expect(allowed.body?.name === "Ada", "POST /api/users with the key did not answer with the created user");

    const list = await request("GET", "/api/users");
    expect(list.status === 200, `GET /api/users without a key answered ${list.status} after a user was created`);
    expect(Array.isArray(list.body) && list.body.length === 1, "the user created with the key was not stored");
}
