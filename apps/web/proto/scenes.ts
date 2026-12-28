import { offlineWorld } from "./offline";
import { bigWorld, emptyWorld, longWorld, normalWorld, World } from "./world";

export type Scene = {
  id: string;
  title: string;
  hint: string;
  world: () => World;
  // What the bookmarks, collections and tags answer. The session, the account
  // and the configuration always load, so the scene shows inside the app.
  data?: "never" | "fails";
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
  // PROPOSAL: two ways to open offline copies, for the owner to choose from
  {
    id: "offline-a",
    title: "Offline A",
    hint: "Proposal: a switch Online / Offline in the collection",
    world: () => offlineWorld("switch"),
  },
  {
    id: "offline-b",
    title: "Offline B",
    hint: "Proposal: a place of its own in the menu",
    world: () => offlineWorld("menu"),
  },
];

export const DEFAULT_SCENE = SCENES[0];

export const sceneById = (id?: string | null) =>
  SCENES.find((scene) => scene.id === id) ?? DEFAULT_SCENE;
