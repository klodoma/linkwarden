import { ReactNode, useEffect, useState } from "react";
import { useRouter } from "next/router";
import AuthRedirect from "@/layouts/AuthRedirect";
import useInitialData from "@/hooks/useInitialData";
import useTheme from "@/hooks/useTheme";
import { useUpdateUserPreference, useUser } from "@linkwarden/router/user";
import ProtoBar, { BAR_HEIGHT } from "./ProtoBar";
import {
  CATALOGUE,
  framed,
  onThemeRemembered,
  rememberedTheme,
  rememberTheme,
} from "./install";
import { isTouchDevice, readSize } from "./sizes";

// Takes the place of AuthRedirect in _app.tsx (see nextConfig.js): the same,
// under the prototype's bar
export default function Shell({ children }: { children: ReactNode }) {
  const router = useRouter();

  // The bar and the catalogue read the browser's state, so not on the server
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // The menu marks the entry whose address is exactly the page's, so the scene,
  // the theme and the frame's mark leave the address once they are read (see
  // install.ts)
  useEffect(() => {
    if (!router.isReady) return;

    const { scene, theme, frame, ...query } = router.query;
    if ((scene || theme || frame) && router.pathname !== CATALOGUE)
      router.replace({ pathname: router.pathname, query }, undefined, {
        shallow: true,
      });
  }, [router.isReady, router.asPath]);

  useSharedTheme(router.pathname !== CATALOGUE);

  // At a device's size the page is the one in the frame. This one waits, so
  // that no dialog of it opens behind the frame and takes the keyboard.
  const inFrame =
    mounted &&
    !framed &&
    !isTouchDevice() &&
    readSize(new URL(window.location.href)).size !== "desktop";

  return (
    <>
      {mounted && !framed && (
        <>
          <style>{`
            .h-screen { height: calc(100vh - ${BAR_HEIGHT}) !important; }
            /* The panel at the side, whose buttons are at its top */
            .fixed.bottom-0.h-full { height: calc(100% - ${BAR_HEIGHT}) !important; }
            .min-h-screen { min-height: calc(100vh - ${BAR_HEIGHT}) !important; }
          `}</style>
          <ProtoBar />
        </>
      )}
      {inFrame ? null : router.pathname === CATALOGUE ? (
        mounted && <CatalogueShell>{children}</CatalogueShell>
      ) : (
        <AuthRedirect>{children}</AuthRedirect>
      )}
    </>
  );
}

const isTheme = (theme?: string | null): theme is "light" | "dark" | "auto" =>
  theme === "light" || theme === "dark" || theme === "auto";

// The bar's theme buttons are outside the frame and the app's own are inside:
// each page follows the other through the theme the tab remembers
function useSharedTheme(enabled: boolean) {
  const { data: user } = useUser();
  const { mutate } = useUpdateUserPreference();
  const theme = user?.theme;

  useEffect(() => {
    if (!enabled) return;
    return onThemeRemembered(() => {
      const remembered = rememberedTheme();
      if (isTheme(remembered)) mutate({ theme: remembered });
    });
  }, [enabled, mutate]);

  useEffect(() => {
    if (enabled && framed && isTheme(theme) && theme !== rememberedTheme())
      rememberTheme(theme);
  }, [enabled, theme]);
}

// AuthRedirect without the redirect, which knows only the app's own pages
function CatalogueShell({ children }: { children: ReactNode }) {
  const { data: user } = useUser();
  useInitialData();
  useTheme();

  return user?.id ? <>{children}</> : null;
}
