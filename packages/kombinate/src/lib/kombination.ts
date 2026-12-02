/*
 * SPDX-License-Identifier: MIT
 * Copyright (c) 2026 Mateusz Paduszyński
 */
export type Kombination = {
  readonly [KOMBINATION]: true;
  readonly resources: readonly KubeResource[];
};

export function defineKombination(spec: { resources: KubeResource[] }): Kombination {
  return { [KOMBINATION]: true, resources: spec.resources };
}

/** @internal */
export function isKombination(x: unknown): x is Kombination {
  return x !== null && typeof x === 'object' && KOMBINATION in x && x[KOMBINATION] === true;
}

export type KubeResource = {
  apiVersion: string;
  kind: string;
  metadata?: {
    name?: string;
    namespace?: string;
    labels?: Record<string, string>;
    annotations?: Record<string, string>;
  };
  [x: string]: unknown;
};

const KOMBINATION = Symbol.for('KOMBINATION');
