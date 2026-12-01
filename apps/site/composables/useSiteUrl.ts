/**
 * Turns a path of the site, such as `/components`, into the address to write in an `href` or a
 * `src`: the path under the base the site is served from. `NuxtLink` does this by itself. A Varde
 * component that takes an `href`, and a frame, are given a plain address, and get it from here.
 */
export function useSiteUrl(): (path: string) => string {
  const base = useRuntimeConfig().app.baseURL.replace(/\/$/, '')
  return (path) => `${base}${path}`
}
