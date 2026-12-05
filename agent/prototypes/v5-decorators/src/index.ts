/**
 * A prototype of a decorator-first ExpressoTS v5, for decision D1. Not a
 * framework release: the smallest API that lets an agent build the
 * benchmark's tasks, on the @expressots/micro runtime.
 *
 * Decorators "done right": nothing relies on emitted type metadata, so it
 * runs the same under tsc, tsx and esbuild. Every constructor dependency is
 * named with @Inject, schemas are given to the route decorator, controllers
 * and providers are created once, and wiring mistakes stop the start with
 * a message that names the class.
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

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Class<T = unknown> = new (...args: Array<any>) => T;
type Token = Class | string | symbol;
type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface RouteOptions {
  body?: StandardSchema;
  params?: StandardSchema;
  query?: StandardSchema;
  /** The status of a value the handler returns. Defaults to 200. */
  status?: number;
  /** Middleware for this route alone, run before the handler. */
  middleware?: Array<Middleware>;
}

type ParamKind = "body" | "param" | "query" | "request" | "header";

const controllers = new WeakMap<Function, string>();
const routes = new WeakMap<Function, Array<{ method: Method; path: string; key: string; options: RouteOptions }>>();
const handlerParams = new WeakMap<Function, Map<string, Array<{ index: number; kind: ParamKind; name?: string }>>>();
const injections = new WeakMap<Function, Map<number, Token>>();
const injectables = new WeakSet<Function>();
const modules = new WeakMap<Function, ModuleOptions>();

/** Mark a class as a controller; its routes are under `prefix`. */
export function Controller(prefix = ""): ClassDecorator {
  return (target) => {
    controllers.set(target, prefix);
  };
}

function route(method: Method) {
  return (path = "/", options: RouteOptions = {}): MethodDecorator =>
    (target, key) => {
      const ctor = target.constructor;
      const list = routes.get(ctor) ?? [];
      list.push({ method, path, key: String(key), options });
      routes.set(ctor, list);
    };
}

export const Get = route("GET");
export const Post = route("POST");
export const Put = route("PUT");
export const Patch = route("PATCH");
export const Delete = route("DELETE");

function handlerParam(kind: ParamKind, name?: string): ParameterDecorator {
  return (target, key, index) => {
    if (key === undefined) throw new Error(`@${kind} can only be used on a route method's parameter.`);
    const ctor = (target as object).constructor;
    const byMethod = handlerParams.get(ctor) ?? new Map();
    const list = byMethod.get(String(key)) ?? [];
    list.push({ index, kind, name });
    byMethod.set(String(key), list);
    handlerParams.set(ctor, byMethod);
  };
}

/** The body, validated by the route's `body` schema when it has one. */
export const Body = (): ParameterDecorator => handlerParam("body");
/** A path parameter, or all of them with no name; validated by the route's `params` schema. */
export const Param = (name?: string): ParameterDecorator => handlerParam("param", name);
/** A query value, or the whole query with no name; validated by the route's `query` schema. */
export const Query = (name?: string): ParameterDecorator => handlerParam("query", name);
/** A request header, by name. */
export const Header = (name: string): ParameterDecorator => handlerParam("header", name.toLowerCase());
/** The Fetch request. */
export const Req = (): ParameterDecorator => handlerParam("request");

/** Mark a class as something the container can create and inject. */
export function Injectable(): ClassDecorator {
  return (target) => {
    injectables.add(target);
  };
}

/** Name what a constructor parameter receives. Every constructor parameter needs one. */
export function Inject(token: Token): ParameterDecorator {
  return (target, key, index) => {
    if (key !== undefined) throw new Error("@Inject can only be used on a constructor parameter.");
    const ctor = target as Function;
    const map = injections.get(ctor) ?? new Map();
    map.set(index, token);
    injections.set(ctor, map);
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
export function Module(options: ModuleOptions): ClassDecorator {
  return (target) => {
    modules.set(target, options);
  };
}

function nameOf(token: Token): string {
  return typeof token === "function" ? token.name : String(token);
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

  get<T>(token: Token, requester: string, chain: Array<string> = []): T {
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
    const tokens = injections.get(type) ?? new Map<number, Token>();
    const args = Array.from({ length: type.length }, (_, index) => {
      const token = tokens.get(index);
      if (token === undefined) {
        throw new Error(
          `${type.name}'s constructor parameter ${index} has no @Inject. ` +
            `Name what it receives: constructor(@Inject(Type) private readonly name: Type).`,
        );
      }
      return this.get(token, `${type.name} (constructor parameter ${index})`, chain);
    });
    return new type(...args);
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
    const prefix = controllers.get(type);
    if (prefix === undefined) throw new Error(`${type.name} is listed as a controller but has no @Controller().`);
    const instance = container.create(type) as Record<string, (...args: Array<unknown>) => unknown>;
    for (const { method, path, key, options: routeOptions } of routes.get(type) ?? []) {
      const parameters = handlerParams.get(type)?.get(key) ?? [];
      const handler = async (request: Request, ctx: Parameters<Middleware>[1]): Promise<unknown> => {
        const body = routeOptions.body
          ? await validate(routeOptions.body, await ctx.body(), "body")
          : parameters.some((p) => p.kind === "body")
            ? await ctx.body()
            : undefined;
        const params = (
          routeOptions.params ? await validate(routeOptions.params, ctx.params, "path parameters") : ctx.params
        ) as Record<string, unknown>;
        const query = (
          routeOptions.query ? await validate(routeOptions.query, ctx.query, "query") : ctx.query
        ) as Record<string, unknown>;
        const args: Array<unknown> = [];
        for (const parameter of parameters) {
          args[parameter.index] =
            parameter.kind === "body"
              ? body
              : parameter.kind === "param"
                ? parameter.name
                  ? params[parameter.name]
                  : params
                : parameter.kind === "query"
                  ? parameter.name
                    ? query[parameter.name]
                    : query
                  : parameter.kind === "header"
                    ? request.headers.get(parameter.name ?? "")
                    : request;
        }
        const result = await instance[key](...args);
        if (routeOptions.status === undefined || result instanceof Response) return result;
        if (result === undefined) return new Response(null, { status: routeOptions.status });
        return Response.json(result, { status: routeOptions.status });
      };
      const register = { GET: app.get, POST: app.post, PUT: app.put, PATCH: app.patch, DELETE: app.delete }[method];
      register(`${prefix}${path === "/" ? "" : path}` || "/", ...(routeOptions.middleware ?? []), handler);
    }
  }
  return app;
}
