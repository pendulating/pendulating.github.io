import type { CollectionEntry } from "astro:content";
import type {
  BlogCollectionName,
  ProjectCollectionName,
} from "../flair/config";

export type PostEntry = CollectionEntry<BlogCollectionName>;
export type PostData = PostEntry["data"];

export type ProjectEntry = CollectionEntry<ProjectCollectionName>;
export type ProjectData = ProjectEntry["data"];

export interface TagInfo {
  tag: string;
  tagName: string;
}
