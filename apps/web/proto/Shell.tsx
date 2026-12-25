import { ReactNode, useEffect, useState } from "react";
import { useRouter } from "next/router";
import AuthRedirect from "@/layouts/AuthRedirect";
import useInitialData from "@/hooks/useInitialData";
import useTheme from "@/hooks/useTheme";
import { useUser } from "@linkwarden/router/user";
import ProtoBar, { BAR_HEIGHT } from "./ProtoBar";
import { CATALOGUE } from "./install";

// Takes the place of AuthRedirect in _app.tsx (see nextConfig.js): the same,
// under the prototype's bar
export default function Shell({ children }: { children: ReactNode }) {
  const router = useRouter();

  // The bar and the catalogue read the browser's state, so not on the server
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // The menu marks the entry whose address is exactly the page's, so the scene
  // and the theme leave the address once they are read (see install.ts)
  useEffect(() => {
    if (!router.isReady) return;

    const { scene, theme, ...query } = router.query;
    if ((scene || theme) && router.pathname !== CATALOGUE)
      router.replace({ pathname: router.pathname, query }, undefined, {
        shallow: true,
      });
  }, [router.isReady, router.asPath]);

  return (
    <>
      {mounted && (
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
      {router.pathname === CATALOGUE ? (
        mounted && <CatalogueShell>{children}</CatalogueShell>
      ) : (
        <AuthRedirect>{children}</AuthRedirect>
      )}
    </>
  );
}

// AuthRedirect without the redirect, which knows only the app's own pages
function CatalogueShell({ children }: { children: ReactNode }) {
  const { data: user } = useUser();
  useInitialData();
  useTheme();

  return user?.id ? <>{children}</> : null;
}
