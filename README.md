# kombinate

A Kubernetes manifest generator written in TypeScript. Instead of YAML templating (Helm, Kustomize), you describe your resources in a plain TypeScript file — `kombination.ts` — and let `kombinate` type-check and render them as a multi-document YAML stream.

> **Status:** early development (`0.1.0`). The API may change.

## Monorepo layout

| Package                                      | Description         |
| -------------------------------------------- | ------------------- |
| [`packages/kombinate`](./packages/kombinate) | The CLI and library |

## How it works

1. You write a `kombination.ts` file that default-exports a `Kombination` (a set of resources).
2. `kombinate build` type-checks your code with the real TypeScript compiler (type errors fail the build), imports it at runtime, and prints the resulting resources as YAML to stdout.

```bash
npx kombinate build my-app > manifests.yaml
kubectl apply -f manifests.yaml
```

See [`packages/kombinate`](./packages/kombinate) for the full documentation.

## Development

Requirements: Node >= 24.22.

```bash
npm install
npm run build:packages/kombinate   # build the package
npm run eslint                     # lint
```

Pre-commit hooks (Husky + lint-staged) run Prettier and ESLint on staged files.

## License

[MIT](./LICENSE)
