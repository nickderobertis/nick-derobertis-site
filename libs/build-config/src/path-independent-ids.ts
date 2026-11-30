import { createHash } from "node:crypto";
import { sep } from "node:path";
import type {
  Compiler,
  Module,
  OptimizationSplitChunksCacheGroupTestFn,
} from "@rspack/core";

/** The chunk graph a split-chunks `test` is handed, which rspack does not export by name. */
type ChunkGraph =
  Parameters<OptimizationSplitChunksCacheGroupTestFn>[1]["chunkGraph"];

/**
 * Whether a module is one Module Federation generates and rspack names by an
 * absolute path: the module providing a share scope with this build's copy of
 * a share, the one consuming it with that copy as its fallback, and the inline
 * `data:` module that imports the federation runtime into each entry. rspack's
 * `deterministic` ids hash each of these names as it stands, where every other
 * module's name is first made relative to the compiler's context.
 */
function isFederationModule(identifier: string) {
  return (
    identifier.startsWith("consume shared module ") ||
    identifier.startsWith("provide shared module ") ||
    identifier.includes(
      "data:text/javascript,import%20__module_federation_bundler_runtime__%20",
    )
  );
}

/**
 * Wide enough that the few federation modules a build has rarely meet one
 * another, and the same four digits `deterministic` gives a build of this
 * size, so an id assigned here costs no more bytes than the one it replaces.
 */
const idRange = 10_000;

/**
 * A module's name with the workspace root taken out of every path in it, which
 * is what makes it the same in every checkout. The runtime module carries its
 * path percent-encoded inside a `data:` URL, so the name is decoded first.
 */
export function pathIndependentName(identifier: string, root: string) {
  let decoded = identifier;
  try {
    decoded = decodeURIComponent(identifier);
  } catch {
    // A name that is not valid percent-encoding carries its paths unencoded.
  }
  return decoded.split(`${root}${sep}`).join("");
}

/**
 * The federation modules among `modules` still without an id, by the name an
 * id is derived from. rspack types this hook's modules as its plain `Module`,
 * which declares no `id`, but hands each over as a proxy whose `id` it reads
 * back as the assignment and whose `identifier` is the string itself rather
 * than the method it is elsewhere; both are therefore read as properties here.
 */
function federationModuleNames(modules: Iterable<object>, root: string) {
  const named: { name: string; module: object }[] = [];
  for (const module of modules) {
    const identifier: unknown = Reflect.get(module, "identifier");
    const name =
      typeof identifier === "function"
        ? String(identifier.call(module))
        : String(identifier);
    if (Reflect.get(module, "id") == null && isFederationModule(name))
      named.push({ name: pathIndependentName(name, root), module });
  }
  return named.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

/**
 * The name of the chunk a consumed share is split into: its share scope and
 * key, which are the same in every checkout, where the module's own name ends
 * in the absolute path of its fallback.
 */
export function shareChunkName(identifier: string) {
  const share = /^consume shared module \(([^)]+)\) (.+?)@/.exec(identifier);
  return share
    ? `federation-share-${share[1]}-${share[2]}`.replace(/[^\w-]+/g, "-")
    : undefined;
}

/**
 * Whether Nx's `default` split-chunks group would put this consumed share into
 * a chunk with nothing else in it: it is consumed from at least two async
 * chunks, which is what that group requires, and no other module is consumed
 * from exactly the same ones, which is what that group would bundle it with.
 * Claiming only those keeps every chunk the build already had, so the one
 * thing taking them over changes is the name a chunk's id is hashed from.
 */
export function splitsAlone(module: Module, chunkGraph: ChunkGraph) {
  const asyncChunks = (candidate: Module) =>
    chunkGraph.getModuleChunks(candidate).filter((c) => !c.canBeInitial());
  const own = asyncChunks(module);
  const [first] = own;
  if (first === undefined || own.length < 2) return false;
  const identifier = module.identifier();
  return chunkGraph.getChunkModules(first).every((other) => {
    if (other.identifier() === identifier) return true;
    const theirs = asyncChunks(other);
    return (
      theirs.length !== own.length ||
      theirs.some((chunk) => !own.includes(chunk))
    );
  });
}

/**
 * Gives every module Module Federation generates an id derived from its name
 * with the checkout's own path taken out, before rspack's `deterministic` ids
 * assign the rest around them.
 *
 * Left to `deterministic`, those ids hash the absolute paths in those names,
 * so the same commit built in two checkouts emitted different module ids,
 * different chunk ids, and bundles a few bytes apart. Nx keys a build's cache
 * on its inputs, not on where it ran, so a build replayed from another
 * checkout's cache carried that checkout's bytes, and the bundle budgets
 * measured over it moved with whichever checkout last filled the cache.
 *
 * Ids are taken in name order and probe upward on a collision, so they depend
 * on nothing but the names, and `deterministic` treats every id assigned here
 * as already in use.
 *
 * A chunk's `deterministic` id has the same flaw one level up: a chunk with no
 * name is identified by its modules' names, and Nx's `default` split-chunks
 * group puts each share a build consumes from two places into a chunk of its
 * own, so that chunk's id hashed its fallback's absolute path, and could take
 * the id an exposed page's chunk would otherwise have had. rspack offers no
 * hook to assign a chunk id, so this splits exactly those chunks — the ones
 * `splitsAlone` picks out — at a priority just above that group, and names
 * each after its share. Such a chunk carries no JavaScript, so its name
 * reaches no file; it only gives `deterministic` a name to hash. It must
 * therefore be listed after `NxAppRspackPlugin`, which replaces the whole
 * `optimization` it finds.
 */
export class PathIndependentFederationIdsPlugin {
  /** @param root the workspace root every path in a federation module's name is under */
  constructor(private readonly root: string) {}

  apply(compiler: Compiler) {
    const root = this.root;
    const splitChunks = compiler.options.optimization?.splitChunks;
    if (typeof splitChunks === "object" && splitChunks.cacheGroups)
      splitChunks.cacheGroups.federationShares = {
        type: "consume-shared-module",
        chunks: "async",
        minChunks: 2,
        priority: 11,
        test: (module, { chunkGraph }) => splitsAlone(module, chunkGraph),
        name: (module) => shareChunkName(module.identifier()),
      };
    compiler.hooks.compilation.tap(
      "PathIndependentFederationIdsPlugin",
      (compilation) => {
        compilation.hooks.beforeModuleIds.tap(
          "PathIndependentFederationIdsPlugin",
          (modules) => {
            const used = new Set<number>();
            for (const { name, module } of federationModuleNames(
              modules,
              root,
            )) {
              let id =
                createHash("sha256").update(name).digest().readUInt32BE(0) %
                idRange;
              while (used.has(id)) id = (id + 1) % idRange;
              used.add(id);
              Reflect.set(module, "id", id);
            }
          },
        );
      },
    );
  }
}
