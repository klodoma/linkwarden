import { videosWorld } from "./videos";
import { bigWorld, emptyWorld, longWorld, normalWorld, World } from "./world";

export type Scene = {
  id: string;
  title: string;
  hint: string;
  world: () => World;
  // What the bookmarks, collections and tags answer. The session, the account
  // and the configuration always load, so the scene shows inside the app.
  data?: "never" | "fails";
  // The page it opens on, when it is about one
  page?: string;
  // The video player also repeats a part and plays slower. A proposal.
  practice?: boolean;
};

export const SCENES: Scene[] = [
  {
    id: "normal",
    title: "Normal",
    hint: "Eight collections and two dozen links",
    world: normalWorld,
  },
  {
    id: "empty",
    title: "Empty",
    hint: "A new account, nothing saved yet",
    world: emptyWorld,
  },
  {
    id: "big",
    title: "Thousands",
    hint: "1,234 links, 1,234 tags: the widest numbers",
    world: bigWorld,
  },
  {
    id: "loading",
    title: "Loading",
    hint: "The server never answers",
    world: normalWorld,
    data: "never",
  },
  {
    id: "error",
    title: "Error",
    hint: "The server fails. The app retries for about 7 seconds first",
    world: normalWorld,
    data: "fails",
  },
  {
    id: "long",
    title: "Long names",
    hint: "Long names, 72 collections, 90 tags, 130 links",
    world: longWorld,
  },
  {
    id: "videos",
    title: "Videos",
    hint: "A collection of public videos, played over the page",
    world: videosWorld,
    page: "/collections/9",
  },
  {
    id: "practice",
    title: "Practice",
    hint: "The same videos, played slower and one part again and again",
    world: videosWorld,
    page: "/collections/9",
    practice: true,
  },
];

export const DEFAULT_SCENE = SCENES[0];

export const sceneById = (id?: string | null) =>
  SCENES.find((scene) => scene.id === id) ?? DEFAULT_SCENE;
