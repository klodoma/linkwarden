import { useRouter } from "next/router";
import { useUpdateUserPreference, useUser } from "@linkwarden/router/user";
import { cn } from "@/lib/utils";
import { CATALOGUE, proto, rememberTheme } from "./install";
import { SCENES } from "./scenes";
import { TYPE_SCALES, TypeScaleId } from "./typeScale";

export const BAR_HEIGHT = "2.25rem";

const ITEM = "rounded px-2 py-0.5 whitespace-nowrap hover:bg-white/20";
const ACTIVE = "bg-white text-violet-800 font-semibold hover:bg-white";

export default function ProtoBar({
  typeScale,
  onTypeScale,
}: {
  typeScale: TypeScaleId;
  onTypeScale: (id: TypeScaleId) => void;
}) {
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
      style={{ height: BAR_HEIGHT }}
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
              href={`${page}?scene=${scene.id}`}
              title={scene.hint}
              aria-current={current ? "true" : undefined}
              className={cn(ITEM, current && ACTIVE)}
            >
              {scene.title}
            </a>
          );
        })}
      </div>

      <div className="flex items-center gap-1 ml-auto" aria-label="Type scale">
        {TYPE_SCALES.map((scale) => (
          <button
            key={scale.id}
            type="button"
            title={scale.hint}
            aria-pressed={typeScale === scale.id}
            onClick={() => onTypeScale(scale.id)}
            className={cn(ITEM, typeScale === scale.id && ACTIVE)}
          >
            {scale.title}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-1">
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
          href={CATALOGUE}
          aria-current={inCatalogue ? "page" : undefined}
          className={cn(ITEM, inCatalogue && ACTIVE)}
        >
          Components
        </a>
      </div>
    </nav>
  );
}
