// pnpm loads this file, and runs `beforePacking` on the manifest a tarball is given, for
// `pnpm pack` and `pnpm publish` alike.
//
// pnpm replaces each `workspace:` range in that manifest by the version of the package it names.
// It reads the manifests of those packages at the same time, and adds each name to the field
// when its manifest has been read, so the order of the names in a field is the order the reads
// finished in. Two tarballs of the same files then differ by that order alone, and so does
// everything that is a hash of a tarball: the hash of a snapshot of the eval harness, which a
// round is tied to, and the integrity a lockfile records. So every field that names packages is
// put in the order of the names here, and a tarball is what its files are.

const FIELDS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']

const inOrder = (a, b) => (a < b ? -1 : a > b ? 1 : 0)

module.exports = {
  hooks: {
    beforePacking(manifest) {
      for (const field of FIELDS) {
        if (manifest[field] == null) continue
        manifest[field] = Object.fromEntries(Object.entries(manifest[field]).sort(([a], [b]) => inOrder(a, b)))
      }
      return manifest
    },
  },
}
