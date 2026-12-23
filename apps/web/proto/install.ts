import toast from "react-hot-toast";
import { DEFAULT_SCENE, sceneById } from "./scenes";
import { createServer, NOT_IN_PROTOTYPE } from "./server";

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
