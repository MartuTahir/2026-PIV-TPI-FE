/**
 * Models and pure helpers of the browser of a GITHUB_REPO content (tpi-course): one folder of the
 * tree saved at the pinned commit, and one file of it.
 *
 * The backend speaks snake_case; the global case converter interceptor translates the fields to
 * the camelCase names used here. Paths go from the root of the repository, without a leading or a
 * trailing slash; the root itself is the empty path.
 */

import { CourseContentRepository } from './course-content.models';

/** A file or a folder of the saved tree. */
export type RepositoryEntryType = 'FILE' | 'DIRECTORY';

/** One child of a folder. */
export interface RepositoryEntry {
  name: string;
  path: string;
  type: RepositoryEntryType;
  /** In bytes; null for a folder. */
  size: number | null;
}

/** Answer of GET /course-contents/{id}/repository/tree: one folder, folders first. */
export interface RepositoryFolder {
  path: string;
  /** README of this folder, to show while no file is open; null when it has none. */
  readmePath: string | null;
  repository: CourseContentRepository;
  entries: RepositoryEntry[];
}

/** Why a file is shown only on GitHub. */
export type RepositoryFileReason = 'TOO_LARGE' | 'BINARY';

/** Answer of GET /course-contents/{id}/repository/file. */
export interface RepositoryFile {
  path: string;
  size: number | null;
  previewable: boolean;
  reason: RepositoryFileReason | null;
  /** Plain UTF-8 text: always shown as text, never as HTML. Null when not previewable. */
  content: string | null;
  /** The file at the pinned commit on GitHub. */
  htmlUrl: string;
}

/** One step of the trail from the root to the open folder. */
export interface RepositoryTrailStep {
  /** Path of the folder; the root is the empty path. */
  path: string;
  label: string;
}

/**
 * The trail from the root to a folder: the root, named after the repository, and one step per
 * folder in the path.
 */
export function folderTrail(rootLabel: string, path: string): RepositoryTrailStep[] {
  const segments = path.split('/').filter(Boolean);
  return [
    { path: '', label: rootLabel },
    ...segments.map((segment, index) => ({
      path: segments.slice(0, index + 1).join('/'),
      label: segment,
    })),
  ];
}

/** Folder that holds a path; the root for anything at the top. */
export function parentFolderOf(path: string): string {
  const slash = path.lastIndexOf('/');
  return slash < 0 ? '' : path.slice(0, slash);
}

/** Last segment of a path: the name of the file or folder. */
export function entryNameOf(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1);
}

/** The first seven characters of a commit, as GitHub shows it. */
export function shortCommit(sha: string): string {
  return sha.slice(0, 7);
}

/**
 * A path from the address bar, cleaned the way the backend reads it: no slashes at the ends.
 * Anything else is left for the backend, which only answers paths of the saved tree.
 */
export function normalizeRepositoryPath(raw: string | null | undefined): string {
  return (raw ?? '').replace(/^\/+|\/+$/g, '');
}
