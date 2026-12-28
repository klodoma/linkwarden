import toast from "react-hot-toast";
import { DEFAULT_SCENE, sceneById } from "./scenes";
import { createServer, NOT_IN_PROTOTYPE } from "./server";
import { isFramed } from "./sizes";
import useVideoPlayer from "@/store/videoPlayer";

const SCENE_KEY = "proto.scene";
const THEME_KEY = "proto.theme";

export const CATALOGUE = "/proto/components";

// The address chooses the scene and the theme; the tab keeps them after that
const chosen = (parameter: string, key: string) => {
  const asked = new URLSearchParams(window.location.search).get(parameter);
  if (asked) sessionStorage.setItem(key, asked);
  return asked ?? sessionStorage.getItem(key);
};

export const rememberTheme = (theme: string) =>
  sessionStorage.setItem(THEME_KEY, theme);

export const rememberedTheme = () => sessionStorage.getItem(THEME_KEY);

/** Calls back when the page on the other side of the size switch's frame
    remembers a theme: the two share the tab's storage. */
export const onThemeRemembered = (callback: () => void) => {
  const listener = (event: StorageEvent) => {
    if (event.storageArea === sessionStorage && event.key === THEME_KEY)
      callback();
  };
  window.addEventListener("storage", listener);
  return () => window.removeEventListener("storage", listener);
};

/** Whether this page is the one inside the size switch's frame. Read once,
    since the address loses `?frame=1` as soon as the page moves. */
export const framed = typeof window !== "undefined" && isFramed();

const start = () => {
  // Each part of the catalogue brings its own state, in both themes
  const inCatalogue = window.location.pathname.endsWith(CATALOGUE);
  const scene = inCatalogue
    ? DEFAULT_SCENE
    : sceneById(chosen("scene", SCENE_KEY));
  const theme = inCatalogue ? "light" : chosen("theme", THEME_KEY);
  const server = createServer(
    scene,
    theme === "dark" || theme === "light" ? theme : undefined
  );

  if (scene.practice) useVideoPlayer.setState({ practice: true });

  const realFetch = window.fetch.bind(window);

  window.fetch = async (input, init) => {
    const request = input instanceof Request ? input : undefined;
    const url = new URL(request?.url ?? String(input), window.location.href);
    const sameOrigin = url.origin === window.location.origin;

    // Next's own files and page data
    if (sameOrigin && !url.pathname.startsWith("/api/"))
      return realFetch(input, init);

    if (sameOrigin) {
      const method = init?.method ?? request?.method ?? "GET";
      if (!server.has(method.toUpperCase(), url.pathname))
        toast.error(`${NOT_IN_PROTOTYPE}: ${method} ${url.pathname}`, {
          id: url.pathname,
        });
      return server.fetch(url, { ...init, method });
    }

    // Another site, such as Linkwarden's announcements: never asked
    return new Response(JSON.stringify({ response: NOT_IN_PROTOTYPE }), {
      status: 501,
      headers: { "Content-Type": "application/json" },
    });
  };

  return { scene, server };
};

/** Runs when the app's code loads, so before anything is mounted or asked. */
export const proto = typeof window === "undefined" ? null : start();
