// The one scene with real addresses: a player can only be looked at with videos
// that exist. They are well-known public ones, mostly the Blender Foundation's
// open films. The titles, notes and tags are made up like everything else.
import {
  makeCollection,
  makeLink,
  makeTag,
  normalWorld,
  recount,
} from "./world";

const youtube = (id: string, more = "") =>
  `https://www.youtube.com/watch?v=${id}${more}`;

// Title, address, notes, tags
const VIDEOS: [string, string, string, string[]][] = [
  [
    "The rabbit and the three bullies",
    youtube("aqz-KE-bpKQ"),
    "The butterfly at the start is the reason for everything after it.\nWatch the fur when the wind picks up.",
    ["animals", "to study"],
  ],
  [
    "Looking for a lost dragon (starts at the snow)",
    youtube("eRsGyueVLvQ", "&t=1m20s"),
    "Saved with a start time, so it begins at 1:20.",
    ["to study"],
  ],
  [
    "One minute, upright",
    "https://www.youtube.com/shorts/21VNDhYRoIs",
    "A short: higher than wide.",
    ["short"],
  ],
  [
    "Two men in a machine that never ends",
    youtube("TLkA0RELQ1g", "&list=PLmadeup&index=4"),
    "",
    [],
  ],
  [
    "A video that is not there any more",
    youtube("AAAAAAAAAAA"),
    "Removed since it was saved. What the player says then.",
    ["short"],
  ],
  [
    "A sheep, a rope and a stranger",
    "https://youtu.be/Y-rmzh0PI3c",
    "",
    ["animals", "to study"],
  ],
  [
    "The rabbit again, on Vimeo",
    "https://vimeo.com/1084537",
    "Vimeo has a player of its own.",
    ["animals"],
  ],
  [
    "Eighteen seconds with the elephants",
    youtube("jNQXAC9IVRw"),
    "The first video anybody put on YouTube.",
    ["animals", "short"],
  ],
  [
    "The barber who knows too much, and a title long enough that it has to go over two lines on a phone",
    youtube("mN0zPOpADL4"),
    "",
    ["to study"],
  ],
];

/** The normal scene, with a collection of videos and one page among them. */
export const videosWorld = () => {
  const world = normalWorld();
  const collection = makeCollection({
    id: 9,
    name: "Short films",
    description: "To watch again, a few at a time",
    color: "#0ea5e9",
  });

  const tags = ["animals", "short", "to study"].map((name, i) =>
    makeTag(101 + i, name)
  );
  const links = VIDEOS.map(([name, url, description, names], i) =>
    makeLink(
      { id: 51 + i, name, url, description, pinned: i === 0 },
      collection,
      tags.filter((tag) => names.includes(tag.name))
    )
  );
  // Previous and Next go past it
  const page = makeLink(
    {
      id: 60,
      name: "How a short film is lit",
      url: "https://matinee.example/how-a-short-film-is-lit",
    },
    collection
  );
  page.collectionOrder = 53;

  world.user.collectionOrder = [9, ...world.user.collectionOrder];
  return recount({
    ...world,
    collections: [...world.collections, collection],
    tags: [...world.tags, ...tags],
    links: [...world.links, ...links, page],
  });
};
