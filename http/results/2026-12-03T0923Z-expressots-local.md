| Server | Version | Kind | Requests per second | p99 at saturation | p50 in a burst of 1,000 | p99 in a burst of 1,000 | Errors |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Fastify | 5.12.8 | HTTP server | 35,558 | 5 ms | 2 ms | 22 ms | 0 |
| Express | 5.2.1 | HTTP server | 7,551 | 20 ms | 7 ms | 70 ms | 0 |
| ExpressoTS micro() | 4.3.1, built from 6f73411d | Framework, functional API | 6,689 | 22 ms | 8 ms | 81 ms | 0 |
| NestJS | 12.6.3 | Framework, controllers and DI | 6,597 | 21 ms | 8 ms | 82 ms | 0 |
| ExpressoTS | 4.3.1, built from 6f73411d | Framework, controllers and DI | 5,286 | 26 ms | 10 ms | 107 ms | 0 |
