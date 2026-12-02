# kombinate

A Kubernetes manifest generator in TypeScript. Define your resources in a `kombination.ts` file, get fully type-checked YAML on stdout.

No templating. No `${values}` strings. Just TypeScript:

- **Type safety** — your manifests are checked by the real TypeScript compiler before anything is rendered. If your `kombination.ts` doesn't compile, nothing builds.
- **Plain TypeScript instead of templating** — use variables, loops, functions, and npm packages to compose and reshape resources however you like.
- **Asset imports** — embed files (configs, secrets, scripts) directly into manifests via `?utf8` / `?base64` imports.
- **Bring your own typings** — `KubeResource` is intentionally loose, so you can use any external typings package for fully type-safe manifests, e.g. [`kubernetypes`](https://www.npmjs.com/package/kubernetypes).

## Installation

Requires Node >= 24.22 and TypeScript `^5.9.3 || ^6.x` (peer dependency).

## Quick start

Create a `kombination.ts` in your project:

```ts
// my-app/kombination.ts
import { defineKombination } from 'kombinate';

const deployment = {
  apiVersion: 'apps/v1',
  kind: 'Deployment',
  metadata: { name: 'my-app' },
  spec: {/* ... */},
};

export default defineKombination({
  resources: [deployment],
});
```

Then build:

```bash
npx kombinate build my-app > manifests.yaml
# or from inside the directory:
npx kombinate build > manifests.yaml

kubectl apply -f manifests.yaml
```

Output is a multi-document YAML stream:

```yaml
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: my-app
...
```

## CLI

```
kombinate build [dir]
```

- `dir` defaults to `.` and must contain a `kombination.ts` file.
- The nearest `tsconfig.json` is discovered and its compiler options are used for type-checking (`skipLibCheck` and `noEmit` are forced). Warnings and errors are reported with full diagnostics; a build with type errors fails.
- Rendered YAML is written to stdout — redirect it to a file or pipe it straight into `kubectl apply -f -`.
- Exit codes: `0` success, `1` build error, `2` usage error.

## Library API

### `defineKombination`

Factory used in `kombination.ts` as the default export. It brands the object so the CLI can validate it.

```ts
import { defineKombination } from 'kombinate';

export default defineKombination({
  resources: [/* KubeResource[] */],
});
```

### `KubeResource`

An intentionally loose type — anything with `apiVersion` and `kind`, plus optional `metadata` (`name`, `namespace`, `labels`, `annotations`). Arbitrary fields (e.g. `spec`) are allowed via an index signature, so any Kubernetes object shape works. Since resources are just plain objects, you are free to compose, reshape, and derive them with regular TypeScript before passing them to `defineKombination`.

## Asset imports

Import files as strings using query suffixes — handy for embedding `ConfigMap` / `Secret` data:

```ts
import config from './app-config.yaml?utf8'; // file content as UTF-8 text
import cert from './tls.crt?base64'; // file content as base64
```

For type-checking to know about these modules, enable the `kombinate/types` types in your `tsconfig.json`:

```json
{
  "compilerOptions": {
    "types": ["kombinate/types"]
  }
}
```

(or add `/// <reference types="kombinate/types" />` somewhere in your project).

## License

[MIT](./LICENSE)
