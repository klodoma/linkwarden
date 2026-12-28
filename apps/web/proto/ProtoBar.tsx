import {
  CSSProperties,
  DetailedHTMLProps,
  HTMLAttributes,
  useEffect,
  useRef,
} from "react";
import Router, { useRouter } from "next/router";
import { useUpdateUserPreference, useUser } from "@linkwarden/router/user";
import { cn } from "@/lib/utils";
import { CATALOGUE, proto, rememberTheme } from "./install";
import { SCENES } from "./scenes";
import { keepSize, ProtoSizes } from "./sizes";

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "proto-sizes": DetailedHTMLProps<HTMLAttributes<ProtoSizes>, ProtoSizes>;
    }
  }
}

export const BAR_HEIGHT = "2.25rem";

const ITEM = "rounded px-2 py-0.5 whitespace-nowrap hover:bg-white/20";
const ACTIVE = "bg-white text-violet-800 font-semibold hover:bg-white";

// Read by the size switch: where its frame starts, and violet-800
const STYLE = {
  height: BAR_HEIGHT,
  "--proto-strip": BAR_HEIGHT,
  "--proto-violet": "#5b21b6",
} as CSSProperties;

/** An address of the prototype, at the size this page is shown at. */
const atThisSize = (href: string) => {
  const here = new URL(window.location.href);
  const { pathname, search, hash } = keepSize(here, new URL(href, here));
  return pathname + search + hash;
};

// Desktop, Tablet and Phone. The frame's page moves on its own; the router
// follows it, so Desktop opens on the page the frame was on.
function Sizes() {
  const ref = useRef<ProtoSizes>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const moveTo = (event: Event) => {
      event.preventDefault();
      const url = new URL((event as CustomEvent<{ url: string }>).detail.url);
      Router.replace(url.pathname + url.search + url.hash, undefined, {
        shallow: event.type === "proto-sizes:change",
        scroll: false,
      });
    };

    element.addEventListener("proto-sizes:navigate", moveTo);
    element.addEventListener("proto-sizes:change", moveTo);
    return () => {
      element.removeEventListener("proto-sizes:navigate", moveTo);
      element.removeEventListener("proto-sizes:change", moveTo);
    };
  }, []);

  return <proto-sizes ref={ref} className="ml-auto" />;
}

export default function ProtoBar() {
  const router = useRouter();
  const { data: user } = useUser();
  const updatePreference = useUpdateUserPreference();

  const inCatalogue = router.pathname === CATALOGUE;
  const page = inCatalogue ? "/dashboard" : router.asPath.split(/[?#]/)[0];

  const setTheme = (theme: "light" | "dark") => {
    rememberTheme(theme);
    updatePreference.mutate({ theme });
  };

  return (
    <nav
      aria-label="Prototype"
      data-testid="proto-bar"
      className="sticky top-0 z-[60] flex items-center gap-3 px-3 overflow-x-auto bg-violet-800 text-white text-xs"
      style={STYLE}
    >
      <span
        className="font-semibold whitespace-nowrap"
        title="Made-up data. Nothing is saved."
      >
        Prototype
      </span>

      {/* Links, not buttons, so a scene's address can be copied. Opening one
          loads the page again, which starts the scene afresh. */}
      <div className="flex items-center gap-1" aria-label="Scenes">
        {SCENES.map((scene) => {
          const current = !inCatalogue && scene.id === proto?.scene.id;
          return (
            <a
              key={scene.id}
              href={atThisSize(
                `${
                  scene.page ??
                  // A page only the other scene has
                  (page === proto?.scene.page ? "/dashboard" : page)
                }?scene=${scene.id}`
              )}
              title={scene.hint}
              aria-current={current ? "true" : undefined}
              className={cn(ITEM, current && ACTIVE)}
            >
              {scene.title}
            </a>
          );
        })}
      </div>

      <Sizes />

      <div className="flex items-center gap-1 ml-auto">
        {!inCatalogue &&
          (["light", "dark"] as const).map((theme) => (
            <button
              key={theme}
              type="button"
              aria-pressed={user?.theme === theme}
              onClick={() => setTheme(theme)}
              className={cn(ITEM, user?.theme === theme && ACTIVE)}
            >
              {theme === "light" ? "Light" : "Dark"}
            </button>
          ))}
        <a
          href={atThisSize(CATALOGUE)}
          aria-current={inCatalogue ? "page" : undefined}
          className={cn(ITEM, inCatalogue && ACTIVE)}
        >
          Components
        </a>
      </div>
    </nav>
  );
}
