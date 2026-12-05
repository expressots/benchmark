/**
 * A prototype of a functional-first ExpressoTS v5, for decision D1. Not a
 * framework release: the smallest API that lets an agent build the
 * benchmark's tasks, on the @expressots/micro runtime.
 *
 * A route is a value: a method, a path, schemas, and a handler whose
 * argument types come from the schemas. The application is a value made of
 * routes and dependencies.
 */

import { HttpError, micro, type MicroApp, type Middleware } from "@expressots/micro";

export { HttpError } from "@expressots/micro";
export { serve } from "@expressots/micro/node";
export type { MicroApp, Middleware } from "@expressots/micro";

/** A schema of any library implementing Standard Schema: zod, valibot, arktype. */
export interface StandardSchema<Output = unknown> {
  readonly "~standard": {
    readonly version: 1;
    readonly vendor: string;
    readonly validate: (value: unknown) => SchemaResult<Output> | Promise<SchemaResult<Output>>;
    readonly types?: { readonly input: unknown; readonly output: Output };
  };
}

type SchemaResult<Output> =
  | { readonly value: Output; readonly issues?: undefined }
  | {
      readonly issues: ReadonlyArray<{
        readonly message: string;
        readonly path?: ReadonlyArray<PropertyKey | { readonly key: PropertyKey }>;
      }>;
    };

type OutputOf<S, Otherwise> = S extends StandardSchema<infer Output> ? Output : Otherwise;

/** What a handler receives. */
export interface HandlerInput<Deps, Body, Params, Query> {
  /** The body, validated by the route's `body` schema; `unknown` when it has none. */
  body: Body;
  /** The path parameters, validated by the route's `params` schema. */
  params: Params;
  /** The query string, validated by the route's `query` schema. */
  query: Query;
  /** The application's dependencies. */
  deps: Deps;
  /** The Fetch request, for headers and anything else. */
  request: Request;
}

export interface RouteSpec<Deps, BodySchema, ParamsSchema, QuerySchema> {
  body?: BodySchema;
  params?: ParamsSchema;
  query?: QuerySchema;
  /** The status of a value the handler returns. Defaults to 200. */
  status?: number;
  /** Middleware for this route alone, run before the handler. */
  middleware?: Array<Middleware>;
  handler: (
    input: HandlerInput<
      Deps,
      OutputOf<BodySchema, unknown>,
      OutputOf<ParamsSchema, Record<string, string>>,
      OutputOf<QuerySchema, Record<string, string | Array<string>>>
    >,
  ) => unknown;
}

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

/** A route, made by a router. */
export interface Route<Deps> {
  readonly method: Method;
  readonly path: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly spec: RouteSpec<Deps, any, any, any>;
}

type RouteFactory<Deps> = <
  BodySchema extends StandardSchema | undefined = undefined,
  ParamsSchema extends StandardSchema | undefined = undefined,
  QuerySchema extends StandardSchema | undefined = undefined,
>(
  path: string,
  spec: RouteSpec<Deps, BodySchema, ParamsSchema, QuerySchema>,
) => Route<Deps>;

/**
 * Route factories whose handlers see `Deps`.
 *
 * ```ts
 * export const deps = { users: new UserService() };
 * export const route = router<typeof deps>();
 * ```
 */
export function router<Deps>(): Record<"get" | "post" | "put" | "patch" | "delete", RouteFactory<Deps>> {
  const factory =
    (method: Method): RouteFactory<Deps> =>
    (path, spec) => ({ method, path, spec });
  return {
    get: factory("GET"),
    post: factory("POST"),
    put: factory("PUT"),
    patch: factory("PATCH"),
    delete: factory("DELETE"),
  };
}

async function validate(schema: StandardSchema, value: unknown, part: string): Promise<unknown> {
  const result = await schema["~standard"].validate(value);
  if (!result.issues) return result.value;
  throw new HttpError(400, `The request ${part} is not valid.`, {
    errorCode: "EXP3003",
    details: {
      errors: result.issues.map((issue) => ({
        path: (issue.path ?? []).map((key) => (typeof key === "object" ? key.key : key)).join("."),
        message: issue.message,
      })),
    },
  });
}

export interface AppOptions<Deps> {
  /** A prefix for every route, e.g. `"/api"`. */
  prefix?: string;
  /** The dependencies every handler receives as `deps`. */
  deps: Deps;
  routes: Array<Route<Deps>>;
  /** Middleware for every request, in order. */
  middleware?: Array<Middleware>;
  environment?: string;
}

/**
 * Make the application: a `@expressots/micro` app, served with `serve(app)`.
 */
export function createApp<Deps>(options: AppOptions<Deps>): MicroApp {
  const app = micro({ globalPrefix: options.prefix, environment: options.environment });
  for (const middleware of options.middleware ?? []) app.use(middleware);

  for (const { method, path, spec } of options.routes) {
    const handler = async (request: Request, ctx: Parameters<Middleware>[1]): Promise<unknown> => {
      const body = spec.body ? await validate(spec.body, await ctx.body(), "body") : await ctx.body();
      const params = spec.params ? await validate(spec.params, ctx.params, "path parameters") : ctx.params;
      const query = spec.query ? await validate(spec.query, ctx.query, "query") : ctx.query;
      const result = await spec.handler({ body, params, query, deps: options.deps, request });
      if (spec.status === undefined || result instanceof Response) return result;
      if (result === undefined) return new Response(null, { status: spec.status });
      return Response.json(result, { status: spec.status });
    };
    const register = {
      GET: app.get,
      POST: app.post,
      PUT: app.put,
      PATCH: app.patch,
      DELETE: app.delete,
    }[method];
    register(path, ...(spec.middleware ?? []), handler);
  }
  return app;
}
