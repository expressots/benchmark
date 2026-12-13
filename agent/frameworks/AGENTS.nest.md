# Agent instructions

NestJS 12 application in TypeScript. Modules, controllers and injectable
providers; class-validator and class-transformer installed for validation.

## Entry points

- `src/main.ts`: `NestFactory.create(AppModule)`, `app.setGlobalPrefix("api")`,
  `app.listen(port)`, port from `PORT`. Global pipes, filters and guards are
  set here.
- `src/app.module.ts`: `@Module({ controllers: [...], providers: [...] })`.
  Every controller and provider is listed here, or in a module listed in
  `imports`.
- Controllers: `@Controller("users")` classes in
  `src/<feature>/<feature>.controller.ts`, with `@Get/@Post/@Put/@Patch/@Delete`
  methods. Providers: `@Injectable()` classes in
  `src/<feature>/<feature>.service.ts`.
- Dependencies are constructor parameters typed by their class:
  `constructor(private readonly users: UserService) {}`. Providers are created
  once per application by default.

## Commands

- `npm run dev`: `nest start --watch`, compiled with tsc.
- `npm run build` / `npm run prod`: compile to `dist/` and run it.
- `npm test`: compiles with tsc, then runs `test/**/*.spec.ts` with Node's
  test runner (`node:test`, `node:assert`). Tests build a module with
  `Test.createTestingModule({ controllers, providers }).compile()` from
  `@nestjs/testing`.

## Writing a route

```ts
import { Controller, Get, NotFoundException, Param, ParseIntPipe } from "@nestjs/common";
import { UserService } from "./user.service";

@Controller("users")
export class UserController {
  constructor(private readonly users: UserService) {}

  @Get(":id")
  get(@Param("id", ParseIntPipe) id: number) {
    const user = this.users.find(id);
    if (!user) throw new NotFoundException(`User ${id} not found`);
    return user;
  }
}
```

- `@Body()`, `@Param("name")`, `@Query("name")` and `@Headers("x-name")` give
  the parts of the request. Params and query values are strings; `ParseIntPipe`
  converts and answers 400 when the value is not a number.
- Bodies are validated by `ValidationPipe` from `@nestjs/common` against a DTO
  class with class-validator decorators (`@IsString()`, `@IsInt()`,
  `@Min(1)`, `@ValidateNested()`, `@Type(() => Item)` from class-transformer).
  `main.ts` does not set it up yet: add
  `app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }))`,
  or pass a pipe to one parameter: `@Body(new ValidationPipe(...)) dto: CreateUserDto`.
  A request that breaks the DTO is answered with 400 and a JSON body.
- What the method returns is the response, as JSON: 200, or 201 for `@Post`.
  `@HttpCode(200)` changes it.
- Guards: a class implementing `CanActivate`, applied with `@UseGuards(Guard)`.
  Returning `false` answers 403; throw `UnauthorizedException` for 401.
- Environment variables: `process.env.NAME`.

## Errors

Throw an `HttpException` subclass from `@nestjs/common` for a failure you
expect: `BadRequestException` (400), `UnauthorizedException` (401),
`ForbiddenException` (403), `NotFoundException` (404),
`UnprocessableEntityException` (422). It is answered as JSON:
`{ "statusCode", "message", "error" }`. Any other error is answered with 500
and `{ "statusCode": 500, "message": "Internal server error" }`. A path no
route matches is answered with 404, as JSON.

Three mistakes to avoid:

- A new controller or provider must be listed in a module, or Nest stops at
  start with "Nest can't resolve dependencies" (provider) or the route
  answers 404 (controller).
- `ValidationPipe` is not on by default: without it, a DTO class is not
  checked and any body passes.
- A DTO must be a class, not an interface or a type: class-validator reads the
  decorators on the class at runtime.
