import { Injectable, inject } from '@angular/core';
import {
  DefaultUrlSerializer,
  PRIMARY_OUTLET,
  UrlSegment,
  UrlSegmentGroup,
  UrlTree,
} from '@angular/router';

/** A readable path segment and the resource identifier used by the router and HTTP services. */
export interface RouteName {
  readonly id: string;
  readonly name: string;
  /** Optional stable suffix that also resolves old display names after a rename. */
  readonly key?: string;
}

/** Session-local route names. Feature directories own their namespaces and authorization. */
@Injectable({ providedIn: 'root' })
export class RouteNames {
  private readonly namespaces = new Map<string, readonly RouteName[]>();

  replace(namespace: string, names: readonly RouteName[]): void {
    const identities = new Map<string, string>();
    const conflicts = new Set<string>();
    for (const entry of names) {
      const identity = entry.key ?? entry.name;
      if (identities.has(identity) && identities.get(identity) !== entry.id) {
        conflicts.add(identity);
      }
      identities.set(identity, entry.id);
    }
    this.namespaces.set(
      namespace,
      names.filter(entry => !conflicts.has(entry.key ?? entry.name)),
    );
  }

  clear(namespace: string): void {
    this.namespaces.delete(namespace);
  }

  id(namespace: string, name: string): string | undefined {
    // Course links carry their identity so another authorized recipient needs no directory.
    if (namespace === 'courses') {
      const id = /^[a-z0-9-]+~([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})$/i.exec(name)?.[1];
      if (id) return id;
    }
    return this.namespaces
      .get(namespace)
      ?.find(
        entry =>
          entry.name === name ||
          (entry.key && /^[a-z0-9-]+$/.test(name) && name.endsWith(`-${entry.key}`)),
      )?.id;
  }

  name(namespace: string, id: string): string | undefined {
    return this.namespaces.get(namespace)?.find(entry => entry.id === id)?.name;
  }
}

/**
 * Keeps route parameters as resource IDs while serializing registered names in browser URLs and
 * router links. This also affects router.url, state.url and urlAfterRedirects globally.
 * Read current resource IDs through ActivatedRoute or Router.parseUrl, never string regexes.
 * Course names carry a UUID suffix; resolving a link never grants access to the resource.
 * Only the resource segment is rewritten; query values and nested IDs are untouched.
 */
@Injectable()
export class NamedUrlSerializer extends DefaultUrlSerializer {
  private readonly names = inject(RouteNames);

  override parse(url: string): UrlTree {
    return this.rewrite(super.parse(url), 'id');
  }

  override serialize(tree: UrlTree): string {
    return super.serialize(this.rewrite(tree, 'name'));
  }

  private rewrite(tree: UrlTree, direction: 'id' | 'name'): UrlTree {
    const primary = tree.root.children[PRIMARY_OUTLET];
    if (!primary || primary.segments.length < 2) return tree;
    const namespaceIndex = primary.segments[0].path === 'o' ? 2 : 0;
    const namespace = primary.segments[namespaceIndex];
    const resource = primary.segments[namespaceIndex + 1];
    if (!namespace || !resource) return tree;
    const replacement = this.names[direction](namespace.path, resource.path);
    if (!replacement || replacement === resource.path) return tree;

    // Clone the groups too: their constructor assigns parent pointers to its children.
    const clone = (group: UrlSegmentGroup): UrlSegmentGroup =>
      new UrlSegmentGroup(
        group === primary
          ? group.segments.map((segment, index) =>
              index === namespaceIndex + 1
                ? new UrlSegment(replacement, segment.parameters)
                : segment,
            )
          : group.segments,
        Object.fromEntries(
          Object.entries(group.children).map(([key, child]) => [key, clone(child)]),
        ),
      );
    return new UrlTree(clone(tree.root), tree.queryParams, tree.fragment);
  }
}
