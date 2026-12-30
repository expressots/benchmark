// One line for each server: median requests/s, spread, and v5 over it, round by round.
import fs from "node:fs";
const dir = process.argv[2];
const mid = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
for (const f of fs.readdirSync(dir).filter((n) => n.endsWith(".json"))) {
  const r = JSON.parse(fs.readFileSync(`${dir}/${f}`, "utf8"));
  console.log(`RESULT ${r.machine.node} reliable=${r.reliable} load=${r.loadAverage.before}/${r.loadAverage.after} ${r.machine.cores}x ${r.machine.cpu}`);
  for (const [route, rows] of [["plain", r.results], ["guarded", r.guarded]]) {
    const of = (x) => x.rounds.saturated.map((m) => m.requestsPerSecond);
    const v5 = of(rows.find((x) => x.name === "ExpressoTS 5"));
    for (const x of rows) {
      const q = of(x).map((n, i) => v5[i] / n);
      console.log(`RESULT ${route} | ${x.name} | ${x.saturation.requestsPerSecond} | spread ${x.spread} | v5/it ${mid(q).toFixed(3)} (${Math.min(...q).toFixed(2)}-${Math.max(...q).toFixed(2)}) | errors ${x.saturation.errors}`);
    }
  }
}
