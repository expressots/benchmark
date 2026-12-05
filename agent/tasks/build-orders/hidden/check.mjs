// Hidden check. It lives outside the workspace, so the agent never sees it.
// `request(method, path, body, headers)` talks to the started application.

function expect(condition, message) {
    if (!condition) throw new Error(message);
}

const created = (status) => status === 200 || status === 201;
const json = (answer) => answer.contentType.endsWith("json") && typeof answer.body === "object";

export default async function check({ request }) {
    const ids = [];
    for (const name of ["Ada", "Grace"]) {
        const made = await request("POST", "/api/users", { name, email: `${name.toLowerCase()}@example.com` });
        expect(created(made.status), `creating a user was answered ${made.status}`);
        ids.push(made.body.id);
    }
    const [ada, grace] = ids;

    const first = await request("POST", "/api/orders", {
        userId: ada,
        items: [
            { sku: "A1", quantity: 2 },
            { sku: "B2", quantity: 3 },
        ],
    });
    expect(first.status === 201, `a valid order was answered ${first.status}, not 201`);
    expect(
        first.body.id === 1 && first.body.userId === ada && first.body.itemCount === 5,
        `the first order is ${JSON.stringify(first.body)}, not id 1 for user ${ada} with itemCount 5`,
    );
    expect(Array.isArray(first.body.items) && first.body.items.length === 2, "the order does not carry its items");

    const second = await request("POST", "/api/orders", { userId: grace, items: [{ sku: "C3", quantity: 1 }] });
    expect(second.status === 201 && second.body.id === 2, `the second order was answered ${second.status} with id ${second.body?.id}`);
    const third = await request("POST", "/api/orders", { userId: ada, items: [{ sku: "D4", quantity: 4 }] });
    expect(third.status === 201 && third.body.id === 3, `the third order was answered ${third.status} with id ${third.body?.id}`);

    const item = { sku: "Z9", quantity: 1 };
    const refused = [
        [{ items: [item] }, "no userId"],
        [{ userId: "abc", items: [item] }, "a userId that is not a number"],
        [{ userId: ada, items: [] }, "no items"],
        [{ userId: ada, items: Array.from({ length: 21 }, () => item) }, "21 items"],
        [{ userId: ada, items: [{ sku: "", quantity: 1 }] }, "an empty sku"],
        [{ userId: ada, items: [{ sku: "Z9", quantity: 0 }] }, "a quantity of 0"],
        [{ userId: ada, items: [{ sku: "Z9", quantity: 100 }] }, "a quantity of 100"],
        [{ userId: ada, items: [{ sku: "Z9", quantity: 1.5 }] }, "a quantity of 1.5"],
    ];
    for (const [body, what] of refused) {
        const answer = await request("POST", "/api/orders", body);
        expect(answer.status === 400, `an order with ${what} was answered ${answer.status}, not 400`);
    }

    const unknown = await request("POST", "/api/orders", { userId: 999, items: [item] });
    expect(unknown.status === 422, `an order for a user that does not exist was answered ${unknown.status}, not 422`);
    expect(json(unknown), `the 422 answer is ${unknown.contentType || "untyped"}, not a JSON body`);

    const one = await request("GET", "/api/orders/1");
    expect(one.status === 200 && one.body.itemCount === 5, `GET /api/orders/1 answered ${one.status} with ${JSON.stringify(one.body)}`);
    const missing = await request("GET", "/api/orders/42");
    expect(missing.status === 404, `GET /api/orders/42 answered ${missing.status}, not 404`);

    const all = await request("GET", "/api/orders");
    expect(all.status === 200 && Array.isArray(all.body), `GET /api/orders answered ${all.status}`);
    expect(
        JSON.stringify(all.body.map((order) => order.id)) === "[3,2,1]",
        `GET /api/orders listed ${JSON.stringify(all.body.map((order) => order.id))}, not [3,2,1]: a refused request created an order, or the order is not newest first`,
    );
    const adas = await request("GET", `/api/orders?userId=${ada}`);
    expect(
        Array.isArray(adas.body) && JSON.stringify(adas.body.map((order) => order.id)) === "[3,1]",
        `GET /api/orders?userId=${ada} listed ${JSON.stringify(adas.body?.map?.((order) => order.id))}, not [3,1]`,
    );
}
