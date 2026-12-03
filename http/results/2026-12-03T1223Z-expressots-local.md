| Server | Version | Kind | Requests per second | p99 at saturation | p50 in a burst of 1,000 | p99 in a burst of 1,000 | Errors |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Fastify | 5.12.8 | HTTP server | 41,317 | 4 ms | 1 ms | 9 ms | 0 |
| Express | 5.2.1 | HTTP server | 8,817 | 17 ms | 6 ms | 59 ms | 0 |
| ExpressoTS micro() | 4.3.1, built from aedfcb4f | Framework, functional API | 7,646 | 18 ms | 7 ms | 76 ms | 0 |
| NestJS | 12.6.3 | Framework, controllers and DI | 7,548 | 19 ms | 7 ms | 76 ms | 0 |
| ExpressoTS | 4.3.1, built from aedfcb4f | Framework, controllers and DI | 7,060 | 21 ms | 7 ms | 82 ms | 0 |
