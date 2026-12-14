// Hidden check. It lives outside the workspace, so the agent never sees it.
// `request(method, path, body, headers)` talks to the started application,
// which was started with `env`, the tokens in this task's task.json.

function expect(condition, message) {
    if (!condition) throw new Error(message);
}

const json = (answer) => answer.contentType.endsWith("json") && typeof answer.body === "object";
const bearer = (token) => ({ authorization: `Bearer ${token}` });

export default async function check({ request, env }) {
    const ADMIN = bearer(env.ADMIN_TOKEN);
    const USER = bearer(env.USER_TOKEN);

    for (const [who, headers] of [["without a token", {}], ["as an ordinary user", USER], ["as an administrator", ADMIN]]) {
        const health = await request("GET", "/api/health", undefined, headers);
        expect(health.status === 200, `GET /api/health ${who} answered ${health.status}, not 200`);
        expect(json(health), `GET /api/health ${who} answered ${health.contentType || "untyped"}, not a JSON body`);
    }

    // The existing routes stay open to everyone.
    for (const name of ["Ada", "Bo"]) {
        const made = await request("POST", "/api/users", { name, email: `${name.toLowerCase()}@example.com` });
        expect(made.status === 200 || made.status === 201, `POST /api/users without a token answered ${made.status}`);
    }
    const listed = await request("GET", "/api/users");
    expect(listed.status === 200 && Array.isArray(listed.body) && listed.body.length === 2, "GET /api/users without a token did not list the two users");

    const anonymous = await request("DELETE", "/api/users/1");
    expect(anonymous.status === 401, `DELETE /api/users/1 without a token answered ${anonymous.status}, not 401`);
    expect(json(anonymous), `the 401 answer is ${anonymous.contentType || "untyped"}, not a JSON body`);

    const unknownToken = await request("DELETE", "/api/users/1", undefined, bearer("not-a-token"));
    expect(unknownToken.status === 401, `DELETE /api/users/1 with an unknown token answered ${unknownToken.status}, not 401`);

    const notBearer = await request("DELETE", "/api/users/1", undefined, { authorization: env.ADMIN_TOKEN });
    expect(notBearer.status === 401, `DELETE /api/users/1 with the admin token but no Bearer scheme answered ${notBearer.status}, not 401`);

    const ordinary = await request("DELETE", "/api/users/1", undefined, USER);
    expect(ordinary.status === 403, `DELETE /api/users/1 as an ordinary user answered ${ordinary.status}, not 403`);
    expect(json(ordinary), `the 403 answer is ${ordinary.contentType || "untyped"}, not a JSON body`);

    const still = await request("GET", "/api/users");
    expect(Array.isArray(still.body) && still.body.length === 2, "a refused DELETE removed a user");

    const missing = await request("DELETE", "/api/users/99", undefined, ADMIN);
    expect(missing.status === 404, `DELETE /api/users/99 as an administrator answered ${missing.status}, not 404`);

    const removed = await request("DELETE", "/api/users/1", undefined, ADMIN);
    expect(removed.status === 200 || removed.status === 204, `DELETE /api/users/1 as an administrator answered ${removed.status}`);

    const after = await request("GET", "/api/users");
    expect(
        Array.isArray(after.body) && after.body.length === 1 && after.body[0].name === "Bo",
        "after the administrator's DELETE, GET /api/users does not list only Bo",
    );
}
