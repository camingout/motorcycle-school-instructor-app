/**
 * Test-only resolver for Next.js's marker package.
 * The "server-only" marker has no runtime behavior; Next.js enforces it during
 * bundling. Node's built-in test runner does not apply Next.js's resolver.
 */
export async function resolve(specifier, context, nextResolve) {
  if (specifier === "server-only") {
    return {
      url: "data:text/javascript,export%20{}",
      shortCircuit: true,
    };
  }

  return nextResolve(specifier, context);
}
