import { createHash } from "node:crypto";
import { sep } from "node:path";
import type {
  Compiler,
  Module,
  OptimizationSplitChunksCacheGroup,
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

/** The chunks a split-chunks group selects from, as its `chunks` option names them. */
type ChunkSelection = OptimizationSplitChunksCacheGroup["chunks"];
type GraphChunk = ReturnType<ChunkGraph["getModuleChunks"]>[number];

/**
 * Whether `selection` -- a split-chunks group's `chunks` option, which rspack
 * defaults to `async` -- picks `chunk`.
 */
export function selects(selection: ChunkSelection, chunk: GraphChunk) {
  if (typeof selection === "function") return selection(chunk);
  if (selection instanceof RegExp) return selection.test(chunk.name ?? "");
  if (selection === "all") return true;
  if (selection === "initial") return chunk.canBeInitial();
  return !chunk.canBeInitial();
}

/**
 * Whether the split-chunks group `nx` would put this consumed share into a
 * chunk with nothing else in it: it sits in at least the group's `minChunks`
 * of the chunks the group selects, which is what that group requires, and no
 * other module sits in exactly the same selected chunks, which is what that
 * group would bundle it with. Claiming only those keeps every chunk the build
 * already had, so the one thing taking them over changes is the name a
 * chunk's id is hashed from.
 */
export function splitsAlone(
  module: Module,
  chunkGraph: ChunkGraph,
  nx: Pick<OptimizationSplitChunksCacheGroup, "chunks" | "minChunks">,
) {
  const selected = (candidate: Module) =>
    chunkGraph
      .getModuleChunks(candidate)
      .filter((chunk) => selects(nx.chunks, chunk));
  const own = selected(module);
  const [first] = own;
  if (first === undefined || own.length < (nx.minChunks ?? 1)) return false;
  const identifier = module.identifier();
  return chunkGraph.getChunkModules(first).every((other) => {
    if (other.identifier() === identifier) return true;
    const theirs = selected(other);
    return (
      theirs.length !== own.length ||
      theirs.some((chunk) => !own.includes(chunk))
    );
  });
}

type SplitChunks = NonNullable<
  Compiler["options"]["optimization"]
>["splitChunks"];

/**
 * The split-chunks group that names the chunks `splitsAlone` picks out,
 * derived from the `default` group Nx's app plugin wrote into `splitChunks`
 * rather than restating it: the same `chunks` and `minChunks`, so it claims
 * only what that group would have split, at one priority above it, so it
 * claims them first. A build Nx wrote no such group into gets none.
 */
export function federationSharesGroup(splitChunks: SplitChunks) {
  if (typeof splitChunks !== "object" || !splitChunks.cacheGroups) return;
  const nx = splitChunks.cacheGroups.default;
  if (typeof nx !== "object") return;
  const group = {
    type: "consume-shared-module",
    chunks: nx.chunks,
    minChunks: nx.minChunks,
    priority: (nx.priority ?? 0) + 1,
    test: (module: Module, { chunkGraph }: { chunkGraph: ChunkGraph }) =>
      splitsAlone(module, chunkGraph, nx),
    name: (module: Module) => shareChunkName(module.identifier()),
  } satisfies OptimizationSplitChunksCacheGroup;
  return { cacheGroups: splitChunks.cacheGroups, group };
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
 * `splitsAlone` picks out — through `federationSharesGroup`, read from that
 * group, and names each after its share. Such a chunk carries no JavaScript, so its name
 * reaches no file; it only gives `deterministic` a name to hash. It must
 * therefore be listed after `NxAppRspackPlugin`, which replaces the whole
 * `optimization` it finds.
 */
// llmlint: ignore[changed_behavior_has_e2e] This plugin changes only the build's module and chunk ids, which have no user-visible behaviour of their own; every existing browser journey, standalone and host-composed alike, already runs against artifacts built with it, and the artifact budget test proves the ids are path-independent.
export class PathIndependentFederationIdsPlugin {
  /** @param root the workspace root every path in a federation module's name is under */
  constructor(private readonly root: string) {}

  apply(compiler: Compiler) {
    const root = this.root;
    const companion = federationSharesGroup(
      compiler.options.optimization?.splitChunks,
    );
    if (companion) companion.cacheGroups.federationShares = companion.group;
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
