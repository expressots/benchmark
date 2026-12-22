// The 2024 method, for anyone who has k6: ramp to 1,000 virtual users,
// each sending one request a second, for a minute and a half.
//
//   TARGET=http://127.0.0.1:3000 k6 run http/k6/script.js
//
// ROUTE and TOKEN ask for another route, such as the guarded one:
//
//   TARGET=http://127.0.0.1:3000 ROUTE=/me TOKEN=<BENCH_TOKEN of the server> k6 run http/k6/script.js
//
// It is a reconstruction: the script of the 2024 run was not kept. Its
// published summary ("1 scenario, 1000 max VUs, 1m30s max duration",
// iterations of one second) is what this reproduces.

import http from "k6/http";
import { check, sleep } from "k6";

export const options = {
    stages: [
        { duration: "30s", target: 1000 },
        { duration: "30s", target: 1000 },
        { duration: "30s", target: 0 },
    ],
};

const params = __ENV.TOKEN ? { headers: { Authorization: `Bearer ${__ENV.TOKEN}` } } : {};

export default function () {
    const response = http.get(`${__ENV.TARGET}${__ENV.ROUTE || "/hello"}`, params);
    check(response, { "status is 200": (r) => r.status === 200 });
    sleep(1);
}
