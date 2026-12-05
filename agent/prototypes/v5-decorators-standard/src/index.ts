/**
 * A prototype of a decorator-first ExpressoTS v5 on standard (TC39)
 * decorators, for decision D1. Not a framework release: the smallest API
 * that lets an agent build the benchmark's tasks, on the @expressots/micro
 * runtime.
 *
 * No `experimentalDecorators` and no parameter decorators, which the
 * standard does not have. A handler receives one object, `{ body, params,
 * query, request }`, and the route decorator checks the handler's parameter
 * type against the route's schemas: a body typed without a `body` schema
 * does not compile. Dependencies come from `inject(Type)` in a field.
 * Controllers and providers are created once, and wiring mistakes stop the
 * start with a message that names the class.
 */

import { HttpError, micro, type MicroApp, type Middleware } from "@expressots/micro";

export { HttpError } from "@expressots/micro";
export { serve } from "@expressots/micro/node";
export type { MicroApp, Middleware } from "@expressots/micro";

// TypeScript hands decorators a metadata object only where Symbol.metadata
// exists, and Node does not define it yet. esbuild (tsx) uses this same symbol.
(Symbol as { metadata?: symbol }).metadata ??= Symbol.for("Symbol.metadata");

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

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Class<T = unknown> = new (...args: Array<any>) => T;
type Token = Class | string | symbol;
type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

/** What a handler receives. Without a schema, `body` is `unknown` and `params` and `query` are strings. */
export interface RouteInput<Body = unknown, Params = Record<string, string>, Query = Record<string, string | Array<string>>> {
  /** The body, validated by the route's `body` schema. */
  body: Body;
  /** The path parameters, validated by the route's `params` schema. */
  params: Params;
  /** The query string, validated by the route's `query` schema. */
  query: Query;
  /** The Fetch request, for headers and anything else. */
  request: Request;
}

export interface RouteOptions<BodySchema = undefined, ParamsSchema = undefined, QuerySchema = undefined> {
  body?: BodySchema;
  params?: ParamsSchema;
  query?: QuerySchema;
  /** The status of a value the handler returns. Defaults to 200. */
  status?: number;
  /** Middleware for this route alone, run before the handler. */
  middleware?: Array<Middleware>;
}

interface RouteRecord {
  method: Method;
  path: string;
  key: string | symbol;
  options: RouteOptions<StandardSchema | undefined, StandardSchema | undefined, StandardSchema | undefined>;
}

const ROUTES = Symbol("expressots.routes");
const METADATA_MISSING =
  "Decorator metadata is unavailable. Compile without experimentalDecorators, and import " +
  "expressots-v5-decorators-standard before declaring controllers.";
const controllers = new WeakMap<Function, { prefix: string; routes: Array<RouteRecord> }>();
const injectables = new WeakSet<Function>();
const modules = new WeakMap<Function, ModuleOptions>();

/** Mark a class as a controller; its routes are under `prefix`. */
export function Controller(prefix = "") {
  return (target: Class, context: ClassDecoratorContext): void => {
    if (!context.metadata) throw new Error(METADATA_MISSING);
    const routes = Object.hasOwn(context.metadata, ROUTES) ? (context.metadata[ROUTES] as Array<RouteRecord>) : [];
    controllers.set(target, { prefix, routes });
  };
}

function route(method: Method) {
  return <
      BodySchema extends StandardSchema | undefined = undefined,
      ParamsSchema extends StandardSchema | undefined = undefined,
      QuerySchema extends StandardSchema | undefined = undefined,
    >(
      path = "/",
      options: RouteOptions<BodySchema, ParamsSchema, QuerySchema> = {},
    ) =>
    <This>(
      handler: (
        this: This,
        input: RouteInput<
          OutputOf<BodySchema, unknown>,
          OutputOf<ParamsSchema, Record<string, string>>,
          OutputOf<QuerySchema, Record<string, string | Array<string>>>
        >,
      ) => unknown,
      context: ClassMethodDecoratorContext<This>,
    ): void => {
      if (context.static || context.private) {
        throw new Error(`@${method[0]}${method.slice(1).toLowerCase()} goes on a public instance method; ${String(context.name)} is ${context.static ? "static" : "private"}.`);
      }
      const metadata = context.metadata;
      if (!metadata) throw new Error(METADATA_MISSING);
      if (!Object.hasOwn(metadata, ROUTES)) metadata[ROUTES] = [];
      (metadata[ROUTES] as Array<RouteRecord>).push({ method, path, key: context.name, options: options as RouteRecord["options"] });
      void handler;
    };
}

export const Get = route("GET");
export const Post = route("POST");
export const Put = route("PUT");
export const Patch = route("PATCH");
export const Delete = route("DELETE");

/** Mark a class as something the container can create and inject. */
export function Injectable() {
  return (target: Class, _context: ClassDecoratorContext): void => {
    injectables.add(target);
  };
}

/** A value to inject under a token: `{ provide: "API_KEY", useValue: process.env.API_KEY }`. */
export interface ValueProvider {
  provide: Token;
  useValue: unknown;
}

export interface ModuleOptions {
  controllers?: Array<Class>;
  providers?: Array<Class | ValueProvider>;
  imports?: Array<Class>;
}

/** Group controllers and the providers they need. */
export function Module(options: ModuleOptions) {
  return (target: Class, _context: ClassDecoratorContext): void => {
    modules.set(target, options);
  };
}

function nameOf(token: Token): string {
  return typeof token === "function" ? token.name : String(token);
}

let creating: { container: Container; requester: string; chain: Array<string> } | undefined;

/**
 * A dependency, while ExpressoTS creates a controller or provider: call it in
 * a field, `private readonly users = inject(UserService);`.
 */
export function inject<T>(token: Class<T>): T;
export function inject<T = unknown>(token: string | symbol): T;
export function inject(token: Token): unknown {
  if (!creating) {
    throw new Error(
      `inject(${nameOf(token)}) was called outside the creation of a class. Call it in a field of a ` +
        "controller or an @Injectable() class: private readonly name = inject(Type);",
    );
  }
  return creating.container.get(token, creating.requester, creating.chain);
}

class Container {
  private readonly instances = new Map<Token, unknown>();
  private readonly classes = new Set<Class>();

  constructor(providers: Array<Class | ValueProvider>) {
    for (const provider of providers) {
      if (typeof provider === "function") this.classes.add(provider);
      else this.instances.set(provider.provide, provider.useValue);
    }
  }

  get<T>(token: Token, requester: string, chain: Array<string>): T {
    if (this.instances.has(token)) return this.instances.get(token) as T;
    if (typeof token !== "function" || !this.classes.has(token)) {
      throw new Error(
        `${nameOf(token)} is not provided. Requested by ${requester}. ` +
          `Add it to the providers of a module: @Module({ providers: [${nameOf(token)}] }).`,
      );
    }
    if (chain.includes(token.name)) {
      throw new Error(`Circular dependency: ${[...chain, token.name].join(" -> ")}.`);
    }
    const instance = this.create(token, [...chain, token.name]);
    this.instances.set(token, instance);
    return instance as T;
  }

  create<T>(type: Class<T>, chain: Array<string> = [type.name]): T {
    if (type.length > 0) {
      throw new Error(
        `${type.name}'s constructor takes ${type.length === 1 ? "a parameter" : `${type.length} parameters`}, and ExpressoTS passes none. ` +
          "Ask for dependencies in fields: private readonly users = inject(UserService);",
      );
    }
    const previous = creating;
    creating = { container: this, requester: type.name, chain };
    try {
      return new type();
    } finally {
      creating = previous;
    }
  }
}

function collect(root: Class): Required<Pick<ModuleOptions, "controllers" | "providers">> {
  const seen = new Set<Class>();
  const result = { controllers: [] as Array<Class>, providers: [] as Array<Class | ValueProvider> };
  const visit = (module: Class): void => {
    if (seen.has(module)) return;
    seen.add(module);
    const options = modules.get(module);
    if (!options) throw new Error(`${module.name} is not a module: decorate it with @Module({ ... }).`);
    for (const imported of options.imports ?? []) visit(imported);
    result.controllers.push(...(options.controllers ?? []));
    result.providers.push(...(options.providers ?? []));
  };
  visit(root);
  return result;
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

export interface AppOptions {
  /** A prefix for every route, e.g. `"/api"`. */
  prefix?: string;
  /** Middleware for every request, in order. */
  middleware?: Array<Middleware>;
  environment?: string;
}

/**
 * Make the application from its root module: a `@expressots/micro` app,
 * served with `serve(app)`. Every controller and its dependencies are created
 * here, so a wiring mistake stops the start.
 */
export function createApp(root: Class, options: AppOptions = {}): MicroApp {
  const { controllers: controllerClasses, providers } = collect(root);
  for (const provider of providers) {
    if (typeof provider === "function" && !injectables.has(provider)) {
      throw new Error(`${provider.name} is listed as a provider but has no @Injectable().`);
    }
  }
  const container = new Container(providers);
  const app = micro({ globalPrefix: options.prefix, environment: options.environment });
  for (const middleware of options.middleware ?? []) app.use(middleware);

  for (const type of controllerClasses) {
    const controller = controllers.get(type);
    if (!controller) throw new Error(`${type.name} is listed as a controller but has no @Controller().`);
    const instance = container.create(type) as Record<string | symbol, (input: RouteInput<unknown, unknown, unknown>) => unknown>;
    for (const { method, path, key, options: routeOptions } of controller.routes) {
      const handler = async (request: Request, ctx: Parameters<Middleware>[1]): Promise<unknown> => {
        const body = routeOptions.body ? await validate(routeOptions.body, await ctx.body(), "body") : await ctx.body();
        const params = routeOptions.params ? await validate(routeOptions.params, ctx.params, "path parameters") : ctx.params;
        const query = routeOptions.query ? await validate(routeOptions.query, ctx.query, "query") : ctx.query;
        const result = await instance[key]({ body, params, query, request });
        if (routeOptions.status === undefined || result instanceof Response) return result;
        if (result === undefined) return new Response(null, { status: routeOptions.status });
        return Response.json(result, { status: routeOptions.status });
      };
      const register = { GET: app.get, POST: app.post, PUT: app.put, PATCH: app.patch, DELETE: app.delete }[method];
      register(`${controller.prefix}${path === "/" ? "" : path}` || "/", ...(routeOptions.middleware ?? []), handler);
    }
  }
  return app;
}
