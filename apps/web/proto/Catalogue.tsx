import { ReactNode, useEffect, useMemo, useState } from "react";
import {
  QueryClient,
  QueryClientProvider,
  useQueryClient,
} from "@tanstack/react-query";
import { useTranslation } from "next-i18next";
import { useCollections } from "@linkwarden/router/collections";
import { useLinks } from "@linkwarden/router/links";
import { useUser } from "@linkwarden/router/user";
import { TagSort } from "@linkwarden/types/global";
import DragNDrop from "@/components/DragNDrop";
import { PortalContainerContext } from "@/components/ui/portal-container";
import { cn } from "@/lib/utils";
import { LinkReorderProvider } from "@/lib/client/linkReorder";
import Sidebar from "@/components/Sidebar";
import SettingsSidebar from "@/components/SettingsSidebar";
import AdminSidebar from "@/components/AdminSidebar";
import SidebarHighlightLink from "@/components/SidebarHighlightLink";
import { ActionIcon } from "@/components/SidebarShell";
import ReleaseInfo, { type Release } from "@/components/ReleaseInfo";
import CollectionCard from "@/components/CollectionCard";
import DashboardItem from "@/components/DashboardItem";
import { DashboardLinks } from "@/components/DashboardLinks";
import LoadFailed from "@/components/LoadFailed";
import NoLinksFound from "@/components/NoLinksFound";
import LinkCard from "@/components/LinkViews/LinkComponents/LinkCard";
import LinkList from "@/components/LinkViews/LinkComponents/LinkList";
import LinkMasonry from "@/components/LinkViews/LinkComponents/LinkMasonry";
import TextInput from "@/components/TextInput";
import PlayButton from "@/components/VideoPlayer/PlayButton";
import Practice, { Part, WHOLE } from "@/components/VideoPlayer/Practice";
import VideoPlayerView from "@/components/VideoPlayer/VideoPlayerView";
import { getEmbeddedVideo } from "@linkwarden/lib/embeddedVideo";
import Checkbox from "@/components/Checkbox";
import CollectionSelection from "@/components/InputSelect/CollectionSelection";
import TagSelection from "@/components/InputSelect/TagSelection";
import { Button, ButtonProps } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Checkbox as SmallCheckbox } from "@/components/ui/checkbox";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DIALOGS } from "./dialogs";
import { proto } from "./install";
import { SCENES } from "./scenes";
import { CONFIG } from "./server";
import {
  makeCollection,
  makeLink,
  POST_LINK_ID,
  previewsOf,
  recount,
} from "./world";

const THEMES = ["light", "dark"] as const;
type Theme = (typeof THEMES)[number];

const SECTIONS = [
  ["text", "Text", TextSizes],
  ["menu", "Menu", Menus],
  ["dashboard-numbers", "Dashboard numbers", DashboardNumbers],
  ["collection-cards", "Collection cards", CollectionCards],
  ["link-cards", "Link cards", LinkCards],
  ["link-lists", "Link lists", LinkLists],
  ["video-player", "Video player", VideoPlayers],
  ["buttons", "Buttons", Buttons],
  ["forms", "Forms", Forms],
  ["dialogs", "Dialogs", Dialogs],
] as const;

/** Each part of the interface in its states, on made-up data. */
export default function Catalogue() {
  // The sections mount after the browser looked for the address's #section
  useEffect(() => {
    document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
  }, []);

  // Each menu shown here would open its own search dialog
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k")
        e.stopPropagation();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, []);

  return (
    <LinkReorderProvider>
      <DragNDrop activeLink={null} setActiveLink={() => {}}>
        <main className="p-5 flex flex-col gap-10">
          <header>
            <h1 className="text-2xl font-thin">Components</h1>
            <nav className="flex flex-wrap gap-4 mt-2 text-sm text-primary">
              {SECTIONS.map(([id, title]) => (
                <a key={id} href={`#${id}`} className="hover:underline">
                  {title}
                </a>
              ))}
            </nav>
          </header>

          {SECTIONS.map(([id, title, Section]) => (
            <section key={id} id={id} className="scroll-mt-12">
              <h2 className="text-xl mb-3">{title}</h2>
              <Section />
            </section>
          ))}
        </main>
      </DragNDrop>
    </LinkReorderProvider>
  );
}

/** The same content on the light and on the dark theme. */
function Both({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      {THEMES.map((theme) => (
        <ThemePanel key={theme} theme={theme}>
          {children}
        </ThemePanel>
      ))}
    </div>
  );
}

function ThemePanel({
  theme,
  children,
}: {
  theme: Theme;
  children: ReactNode;
}) {
  // Menus that open go here instead of <body>, so they get this theme
  const [panel, setPanel] = useState<HTMLElement | null>(null);

  return (
    <div
      ref={setPanel}
      data-theme={theme}
      data-testid={`panel-${theme}`}
      className="bg-base-100 text-base-content border border-neutral-content rounded-xl p-4"
    >
      <PortalContainerContext.Provider value={panel}>
        <div className="flex flex-wrap gap-6 items-start">{children}</div>
      </PortalContainerContext.Provider>
    </div>
  );
}

function State({
  name,
  className,
  children,
}: {
  name: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <figure className={cn("max-w-full", className)}>
      <figcaption className="text-xs text-neutral mb-1">{name}</figcaption>
      {children}
    </figure>
  );
}

function DashboardNumbers() {
  const { t } = useTranslation();

  return (
    <Both>
      {[24, 1234, 0].map((value) => (
        <State key={value} name={value.toLocaleString()}>
          <DashboardItem
            name={t("links")}
            value={value}
            icon="bi-link-45deg"
            href="/links"
          />
        </State>
      ))}
    </Both>
  );
}

/** What a scene's reads answer, for one part of the page. */
function SceneData({
  scene: id,
  children,
}: {
  scene: string;
  children: ReactNode;
}) {
  const client = useMemo(() => {
    const scene = SCENES.find((s) => s.id === id)!;
    const world = recount(scene.world());
    const client = new QueryClient({
      defaultOptions: {
        queries: { staleTime: Infinity, retry: false, retryOnMount: false },
      },
    });
    const tagsKey = [
      "tags",
      { params: `sort=${TagSort.NameAZ}`, shouldUsePaginatedSchema: true },
    ];

    client.setQueryData(["config", "web"], CONFIG);
    client.setQueryData(["user"], world.user);

    if (scene.data) {
      const queryFn = () =>
        scene.data === "never"
          ? new Promise<never>(() => {})
          : Promise.reject(new Error("Made-up error"));
      client.prefetchQuery({ queryKey: ["collections"], queryFn });
      client.prefetchInfiniteQuery({
        queryKey: tagsKey,
        queryFn,
        initialPageParam: 0,
      });
    } else {
      client.setQueryData(["collections"], world.collections);
      client.setQueryData(tagsKey, {
        pages: [{ tags: world.tags, nextCursor: null }],
        pageParams: [0],
      });
    }

    return client;
  }, [id]);

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

// The real menu is as high as the window
const MENU = "[&_#sidebar]:!h-[40rem]";

const COMMIT = "0123456789abcdef0123456789abcdef01234567";
const RELEASED: Release = {
  environment: "production",
  branch: "custom",
  version: "2026.12.25.2",
  commit: COMMIT,
  commit_short: COMMIT.slice(0, 7),
  deployed_at: "2026-12-25T21:00:00Z",
};
const RELEASES: [string, Release][] = [
  ["production", RELEASED],
  ["another environment", { ...RELEASED, environment: "development" }],
  [
    "no release, long branch",
    {
      ...RELEASED,
      environment: "test2",
      branch: "feat/a-branch-whose-name-does-not-fit-in-the-menu",
      version: undefined,
      deployed_at: undefined,
      dirty: true,
    },
  ],
  ["unavailable", {}],
];

function Menus() {
  return (
    <Both>
      {[
        ["Normal", "normal"],
        ["Long names", "long"],
        ["Loading", "loading"],
        ["Empty", "empty"],
        ["Failed to load", "error"],
      ].map(([name, scene]) => (
        <State key={scene} name={name} className={MENU}>
          <SceneData scene={scene}>
            <Sidebar toggleSidebar={() => {}} />
          </SceneData>
        </State>
      ))}
      <State name="Collapsed" className={MENU}>
        <Sidebar toggleSidebar={() => {}} sidebarIsCollapsed />
      </State>
      <State name="Settings" className={MENU}>
        <SettingsSidebar toggleSidebar={() => {}} />
      </State>
      <State name="Administration" className={MENU}>
        <AdminSidebar toggleSidebar={() => {}} />
      </State>
      <State name="Entries: normal, current, can fold, long" className="w-64">
        <div className="flex flex-col gap-2 bg-base-200 p-2">
          <SidebarHighlightLink
            title="Links"
            href="#menu"
            icon="bi-link-45deg"
          />
          <SidebarHighlightLink
            title="Pinned"
            href="#menu"
            icon="bi-pin-angle"
            active
          />
          <SidebarHighlightLink
            title="Collections"
            href="#menu"
            icon="bi-folder"
            expanded
            onToggleExpand={() => {}}
          />
          <SidebarHighlightLink
            title="An entry whose name does not fit in the menu"
            href="#menu"
            icon="bi-hash"
          />
        </div>
      </State>
      {RELEASES.map(([name, release]) => (
        <State key={name} name={`Version: ${name}`} className="w-64">
          <div className="bg-base-200">
            <ReleaseInfo release={release} />
          </div>
        </State>
      ))}
      <State name="Version: collapsed menu" className="w-14">
        <div className="flex flex-col bg-base-200">
          <ReleaseInfo release={RELEASES[1][1]} collapsed />
        </div>
      </State>
    </Both>
  );
}

const VIDEO = "https://www.youtube.com/watch?v=example";
// Public, and only an address here: the catalogue plays nothing
const PUBLIC_VIDEO = "https://www.youtube.com/watch?v=jNQXAC9IVRw";
const LONG_COLLECTION =
  "Research notes for the community garden's autumn planting schedule";

// State, number of links, whether each preview has a picture, and more
const COLLECTION_STATES: [
  string,
  number,
  boolean[],
  { name?: string; url?: string; isPublic?: boolean; shared?: boolean }?,
][] = [
  ["Many links, public", 12, [true, true, true], { isPublic: true }],
  ["Videos, shared", 8, [true, true, true], { url: VIDEO, shared: true }],
  ["Three, one without a picture", 3, [true, false, true]],
  ["Two", 2, [true, true]],
  ["One", 1, [true]],
  ["No pictures", 2, [false, false]],
  ["Empty", 0, []],
  ["Long name", 1, [false], { name: LONG_COLLECTION }],
];

const COLLECTION_CARDS = COLLECTION_STATES.map(
  ([state, count, pictures, { url, ...spec } = {}], i) => {
    const collection = makeCollection({
      id: i + 1,
      name: "Recipes",
      color: ["#f97316", "#a855f7", "#22c55e", "#6366f1"][i % 4],
      ...spec,
    });
    const links = pictures.map((picture, j) =>
      makeLink(
        {
          id: 100 + i * 10 + j,
          name: "Saved page",
          url,
          preview: picture ? "picture" : "none",
        },
        collection
      )
    );

    collection._count = { links: count };
    collection.previews = previewsOf(links);
    return { state, collection };
  }
);

function CollectionCards() {
  return (
    <Both>
      {COLLECTION_CARDS.map(({ state, collection }) => (
        <State key={state} name={state} className="w-80">
          <CollectionCard collection={collection} />
        </State>
      ))}
    </Both>
  );
}

type LinkState = {
  name: string;
  link: ReturnType<typeof makeLink>;
  selected?: boolean;
};

const useLinkStates = () => {
  const { data: collections = [] } = useCollections();
  const [recipes] = collections;

  return useMemo(() => {
    if (!recipes) return [];

    const link = (spec: Partial<Parameters<typeof makeLink>[0]>) =>
      makeLink(
        {
          id: 1,
          name: "Tomato soup in twenty minutes",
          url: "https://simple-soups.example/tomato-soup",
          ...spec,
        },
        recipes
      );

    return [
      { name: "With a picture", link: link({}) },
      { name: "No picture", link: link({ id: 2, preview: "none" }) },
      {
        name: "Post on X without a picture",
        link: link({
          id: POST_LINK_ID,
          name: "Wren Alder on X",
          url: "https://x.com/i/status/1",
        }),
      },

      {
        name: "Video, with a play sign",
        link: link({ id: 8, name: "The first video", url: PUBLIC_VIDEO }),
      },
      {
        name: "Video without a picture",
        link: link({ id: 9, url: PUBLIC_VIDEO, preview: "none" }),
      },
      {
        name: "Video, with an icon picked by hand",
        link: {
          ...link({ id: 10, url: PUBLIC_VIDEO }),
          icon: "Star",
          color: "#eab308",
        },
      },
      { name: "Being saved", link: link({ id: 3, preview: "saving" }) },
      {
        name: "Pinned (the pin shows on hover)",
        link: link({ id: 4, pinned: true }),
      },
      { name: "Original removed", link: link({ id: 8, removed: true }) },
      { name: "Selected", link: link({ id: 5 }), selected: true },
      {
        name: "Long name",
        link: link({
          id: 6,
          name: "An unusually long headline that keeps going well past the point where any card or list row has room for it",
        }),
      },
      {
        name: "PDF file",
        link: link({ id: 7, type: "pdf", url: null, preview: "none" }),
      },
    ] as LinkState[];
  }, [recipes]);
};

const useLinkProps = () => {
  const { t } = useTranslation();
  const { data: user } = useUser();
  const { data: collections = [] } = useCollections();

  return {
    t,
    user,
    collection: collections[0],
    isPublicRoute: false,
    disableDraggable: true,
    toggleSelected: () => {},
    imageHeightClass: "",
  };
};

function LinkCards() {
  const states = useLinkStates();
  const props = useLinkProps();

  return (
    <div className="flex flex-col gap-6">
      <Both>
        {states.map(({ name, link, selected }) => (
          <State key={name} name={name} className="w-72">
            <LinkCard
              {...props}
              link={link}
              isSelected={!!selected}
              editMode={selected}
            />
          </State>
        ))}
        <State name="Loading" className="w-80">
          <DashboardLinks isLoading />
        </State>
      </Both>

      <h3>Masonry</h3>
      <Both>
        {states.map(({ name, link, selected }) => (
          <State key={name} name={name} className="w-72">
            <LinkMasonry
              {...props}
              link={link}
              isSelected={!!selected}
              editMode={selected}
            />
          </State>
        ))}
      </Both>
    </div>
  );
}

function LinkLists() {
  const states = useLinkStates();
  const props = useLinkProps();

  return (
    <Both>
      {states.map(({ name, link, selected }, i) => (
        <State key={name} name={name} className="w-full">
          <LinkList
            {...props}
            link={link}
            count={i}
            isSelected={!!selected}
            editMode={selected}
          />
        </State>
      ))}
      <State name="Empty" className="w-full">
        <NoLinksFound />
      </State>
      <State name="Failed to load" className="w-full">
        <LoadFailed onRetry={() => {}} />
      </State>
    </Both>
  );
}

// Where the site's player goes. The catalogue asks no other site for anything.
const PLAYER = (
  <div className="w-full h-full flex items-center justify-center text-white/70">
    The site&apos;s own player
  </div>
);

type PlayerState = Partial<Parameters<typeof VideoPlayerView>[0]> & {
  name: string;
  url?: string;
  title?: string;
  small?: boolean;
};

const PLAYER_STATES: PlayerState[] = [
  { name: "Playing, in the middle of a list", position: 2, count: 9 },
  { name: "The only video", position: 0, count: 1, onNext: undefined },
  {
    name: "The first of a list that goes on",
    position: 0,
    count: 50,
    more: true,
    onPrevious: undefined,
  },
  { name: "A video of Vimeo", url: "https://vimeo.com/1084537" },
  {
    name: "Its maker allows it only on YouTube",
    position: 2,
    count: 9,
    error: 150,
  },
  { name: "Private or removed", position: 2, count: 9, error: 100 },
  { name: "Any other error", position: 2, count: 9, error: 5 },
  { name: "No answer for ten seconds", position: 2, count: 9, silent: true },
  {
    name: "Long title, on a phone",
    position: 2,
    count: 9,
    small: true,
    title:
      "An unusually long headline that keeps going well past the point where any card or list row has room for it",
  },
  {
    name: "Error on a phone",
    position: 2,
    count: 9,
    small: true,
    error: 150,
  },
  {
    name: "A short",
    position: 2,
    count: 9,
    small: true,
    url: "https://www.youtube.com/shorts/jNQXAC9IVRw",
  },
];

function VideoPlayers() {
  const { data: collections = [] } = useCollections();
  const { links } = useLinks();
  if (!collections.length || !links.length) return null;

  const player = ({ name, url, title, small, ...state }: PlayerState) => {
    const link = {
      ...links[0],
      name: title ?? "The first video",
      url: url ?? PUBLIC_VIDEO,
      description: "A note about this video.\nIt can have more than one line.",
    };
    return (
      <State key={name} name={name} className={small ? "w-96" : "w-[32rem]"}>
        <VideoPlayerView
          link={link}
          video={getEmbeddedVideo(link.url)!}
          onClose={() => {}}
          onPrevious={() => {}}
          onNext={() => {}}
          {...state}
        >
          {PLAYER}
        </VideoPlayerView>
      </State>
    );
  };

  return (
    <Both>
      <State name="Play sign: normal, while selecting links">
        <div className="flex gap-3">
          <PlayButton link={{ ...links[0], url: PUBLIC_VIDEO }} />
          <PlayButton link={{ ...links[0], url: PUBLIC_VIDEO }} inert />
        </div>
      </State>
      {PLAYER_STATES.map(player)}
      <State
        name="Under a YouTube video: slower, and one part again"
        className="w-full"
      >
        <PracticeState part={WHOLE} />
        <PracticeState part={{ from: 72, to: 85, on: true }} />
      </State>
    </Both>
  );
}

function PracticeState({ part: first }: { part: Part }) {
  const [part, setPart] = useState(first);
  const [speed, setSpeed] = useState(first.on ? 0.75 : 1);

  return (
    <div className="mb-3">
      <Practice
        time={75}
        speed={speed}
        part={part}
        onSpeed={setSpeed}
        onPart={setPart}
      />
    </div>
  );
}

const VARIANTS: NonNullable<ButtonProps["variant"]>[] = [
  "default",
  "primary",
  "accent",
  "destructive",
  "outline",
  "secondary",
  "metal",
  "ghost",
  "simple",
  "link",
];

const TEXT_SIZES = [
  ["text-display", "Dashboard numbers"],
  ["text-title", "Page titles"],
  ["text-heading", "Dialog titles"],
  ["text-lg", "Messages, such as an empty list"],
  ["text-base", "Text and forms"],
  ["text-sm font-semibold", "The menu's open entry"],
  ["text-sm font-medium", "The menu's other entries"],
  ["text-sm", "Lists and cards"],
  ["text-xs text-neutral", "Details: dates, counts, addresses"],
];

function TextSizes() {
  return (
    <Both>
      <div className="flex flex-col gap-2">
        {TEXT_SIZES.map(([size, use]) => (
          <div key={size}>
            <p className={size}>{use}</p>
            <p className="text-xs text-neutral">{size}</p>
          </div>
        ))}
      </div>
    </Both>
  );
}

function Buttons() {
  return (
    <Both>
      <State name="Kinds" className="w-full">
        <div className="flex flex-wrap gap-3">
          {VARIANTS.map((variant) => (
            <Button key={variant} variant={variant}>
              {variant}
            </Button>
          ))}
        </div>
      </State>
      <State name="Disabled" className="w-full">
        <div className="flex flex-wrap gap-3">
          {VARIANTS.map((variant) => (
            <Button key={variant} variant={variant} disabled>
              {variant}
            </Button>
          ))}
        </div>
      </State>
      <State name="Sizes: small, normal, large, icon">
        <div className="flex items-center gap-3">
          <Button size="sm">Small</Button>
          <Button>Normal</Button>
          <Button size="lg">Large</Button>
          <Button size="icon" aria-label="Icon">
            <i className="bi-plus-lg" />
          </Button>
        </div>
      </State>
      <State name="Menu action">
        <ActionIcon icon="bi-plus-lg" label="New link" onClick={() => {}} />
      </State>
      <State name="Opens a menu">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="metal">Open the menu</Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuItem>
              <i className="bi-pencil-square" />
              Edit
            </DropdownMenuItem>
            <DropdownMenuItem disabled>
              <i className="bi-share" />
              Share (disabled)
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-error">
              <i className="bi-trash" />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </State>
    </Both>
  );
}

function Forms() {
  const { data: collections = [] } = useCollections();
  const [first] = collections;

  return (
    <Both>
      <State name="Text field: empty, filled, disabled" className="w-72">
        <div className="flex flex-col gap-2">
          <TextInput placeholder="e.g. Recipes" className="bg-base-200" />
          <TextInput
            defaultValue="Tomato soup in twenty minutes"
            className="bg-base-200"
          />
          <TextInput defaultValue="Fixed" disabled className="bg-base-200" />
        </div>
      </State>
      <State name="Text area" className="w-72">
        <textarea
          defaultValue="A longer note about this link."
          className="resize-none w-full rounded-md p-2 h-24 border-neutral-content bg-base-200 focus:border-primary border-solid border outline-none duration-100"
        />
      </State>
      <State name="Tick box: on, off, disabled">
        <Checkbox label="Screenshot" state onClick={() => {}} />
        <Checkbox label="PDF" state={false} onClick={() => {}} />
        <Checkbox label="Readable" state disabled onClick={() => {}} />
        <div className="flex gap-2 mt-2">
          <SmallCheckbox checked aria-label="On" />
          <SmallCheckbox checked={false} aria-label="Off" />
          <SmallCheckbox checked disabled aria-label="Disabled" />
        </div>
      </State>
      <State name="Collection: empty, chosen" className="w-72">
        <div className="flex flex-col gap-2">
          <CollectionSelection onChange={() => {}} showDefaultValue={false} />
          {first && (
            <CollectionSelection
              onChange={() => {}}
              defaultValue={{ label: first.name, value: first.id }}
            />
          )}
        </div>
      </State>
      <State name="Tags: empty, chosen" className="w-72">
        <div className="flex flex-col gap-2">
          <TagSelection onChange={() => {}} />
          <TagSelection
            onChange={() => {}}
            defaultValue={[
              { label: "dinner", value: 4 },
              { label: "quick", value: 7 },
            ]}
          />
        </div>
      </State>
      <State name="Tabs">
        <Tabs defaultValue="link">
          <TabsList>
            <TabsTrigger value="link">Link</TabsTrigger>
            <TabsTrigger value="file">File</TabsTrigger>
            <TabsTrigger value="off" disabled>
              Disabled
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </State>
    </Both>
  );
}

// A dialog covers the window, so one opens at a time, in the theme picked.
// `?dialog=<id>&theme=dark` in the address opens it with the page.
function Dialogs() {
  const queryClient = useQueryClient();
  const { data: collections = [] } = useCollections();
  const { links } = useLinks();
  const [open, setOpen] = useState<string | null>(null);

  const show = (id: string | null, theme: Theme) => {
    // The page's theme follows the account's
    if (proto) proto.server.world.user.theme = theme;
    queryClient.setQueryData(["user"], (user: any) => ({ ...user, theme }));
    setOpen(id);
  };

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const asked = query.get("dialog");
    if (asked) show(asked, query.get("theme") === "dark" ? "dark" : "light");
  }, []);

  if (!collections.length || !links.length) return null;

  const dialog = DIALOGS.find(({ id }) => id === open);

  return (
    <>
      <ul className="grid gap-2 w-fit">
        {DIALOGS.map(({ id, title }) => (
          <li key={id} className="flex items-center gap-2">
            <span className="w-72">{title}</span>
            {THEMES.map((theme) => (
              <Button
                key={theme}
                size="sm"
                data-testid={`dialog-${id}-${theme}`}
                onClick={() => show(id, theme)}
              >
                {theme === "light" ? "Light" : "Dark"}
              </Button>
            ))}
          </li>
        ))}
      </ul>
      {dialog?.render({
        close: () => show(null, "light"),
        collection: collections[0],
        shared: collections.find((c) => c.members.length) ?? collections[0],
        link: links[0],
      })}
    </>
  );
}
