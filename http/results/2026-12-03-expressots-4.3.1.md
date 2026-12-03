| Server | Version | Kind | Requests per second | p99 at saturation | p50 in a burst of 1,000 | p99 in a burst of 1,000 | Errors |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Fastify | 5.12.8 | HTTP server | 40,493 | 4 ms | 2 ms | 13 ms | 0 |
| Express | 5.2.1 | HTTP server | 8,780 | 17 ms | 6 ms | 70 ms | 0 |
| ExpressoTS micro() | 4.3.1 | Framework, functional API | 7,482 | 20 ms | 7 ms | 74 ms | 0 |
| NestJS | 12.6.3 | Framework, controllers and DI | 7,477 | 19 ms | 7 ms | 77 ms | 0 |
| ExpressoTS | 4.3.1 | Framework, controllers and DI | 5,835 | 25 ms | 8 ms | 85 ms | 0 |
