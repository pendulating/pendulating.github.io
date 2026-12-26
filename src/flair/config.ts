export type BlogCollectionName = "blog" | "meBlog" | "llBlog";
export type ProjectCollectionName = "projects" | "meProjects" | "llProjects";
export type AlbumCollectionName = "albums" | "meAlbums";
export type SnipCollectionName = "snips" | "meSnips";
export type PlaylistCollectionName = "playlists" | "mePlaylists";

export type FlairId = "academic" | "me" | "longitudeLane";

/** Route prefix a flair lives under. "/" is the academic (root) flair. */
export type FlairBasePath = "/" | "/me" | "/longitude-lane";

export interface FlairConfig {
  id: FlairId;
  basePath: FlairBasePath;
  label: string;
  homeTitle: string;
  /** Wordmark shown in the header for this flair. */
  logoText: string;
  /** Set the header wordmark and nav labels in the grid alphabet (`GridWordmark`).
   *  Retired: no flair sets this now, so headers render in Parabolica. */
  gridWordmark?: boolean;
  blogCollection: BlogCollectionName;
  projectsCollection: ProjectCollectionName;
  /** Media collections are optional — not every flair carries them. */
  albumsCollection?: AlbumCollectionName;
  snipsCollection?: SnipCollectionName;
  playlistsCollection?: PlaylistCollectionName;
}

export const FLAIRS: Record<FlairId, FlairConfig> = {
  academic: {
    id: "academic",
    basePath: "/",
    label: "Academic",
    homeTitle: "Academic",
    logoText: "Matt Franchi",
    blogCollection: "blog",
    projectsCollection: "projects",
    albumsCollection: "albums",
    snipsCollection: "snips",
    playlistsCollection: "playlists",
  },
  me: {
    id: "me",
    basePath: "/me",
    label: "Me",
    homeTitle: "Me",
    logoText: "Matt Franchi",
    blogCollection: "meBlog",
    projectsCollection: "meProjects",
    albumsCollection: "meAlbums",
    snipsCollection: "meSnips",
    playlistsCollection: "mePlaylists",
  },
  longitudeLane: {
    id: "longitudeLane",
    basePath: "/longitude-lane",
    label: "Longitude Lane",
    homeTitle: "Longitude Lane",
    logoText: "Longitude Lane",
    blogCollection: "llBlog",
    projectsCollection: "llProjects",
  },
};

/** Reverse lookup so components that only receive a basePath can find their flair. */
export const FLAIR_BY_BASE_PATH: Record<FlairBasePath, FlairConfig> = {
  "/": FLAIRS.academic,
  "/me": FLAIRS.me,
  "/longitude-lane": FLAIRS.longitudeLane,
};

export const toFlairPath = (basePath: FlairBasePath, route: string) => {
  const normalizedRoute = route.startsWith("/") ? route : `/${route}`;
  if (basePath === "/") return normalizedRoute;
  return `${basePath}${normalizedRoute}`;
};
