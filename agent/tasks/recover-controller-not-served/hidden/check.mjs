// Hidden check. It lives outside the workspace, so the agent never sees it.
// `request(method, path, body)` talks to the started application.

function expect(condition, message) {
    if (!condition) throw new Error(message);
}

const created = (status) => status === 200 || status === 201;

export default async function check({ request }) {
    const reports = await request("GET", "/api/reports");
    expect(reports.status === 200, `GET /api/reports answered ${reports.status}`);
    expect(Array.isArray(reports.body.reports), "GET /api/reports did not return the reports");
    const users = await request("GET", "/api/users");
    expect(users.status === 200 && Array.isArray(users.body), `GET /api/users answered ${users.status}`);
}
