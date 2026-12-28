import React, { ReactElement, useMemo, useState } from "react";
import { useTranslation } from "next-i18next";
import { ViewMode } from "@linkwarden/types/global";
import MainLayout from "@/layouts/MainLayout";
import LoadFailed from "@/components/LoadFailed";
import PageHeader from "@/components/PageHeader";
import ViewDropdown from "@/components/ViewDropdown";
import Links from "@/components/LinkViews/Links";
import OfflineBar from "@/components/Offline/OfflineBar";
import { SpaceBar } from "@/components/Offline/OfflineSettingsModal";
import { OfflineKind } from "@/components/Offline/offline";
import {
  OfflineMode,
  useCollectionOffline,
  useOfflineCopies,
  useOfflineOption,
} from "@/components/Offline/useOffline";
import usePermissions from "@/hooks/usePermissions";
import getServerSideProps from "@/lib/client/getServerSideProps";
import { cn } from "@/lib/utils";
import { NextPageWithLayout } from "./_app";

// Pages and texts are one kind to somebody looking for an article
const TABS: { id: string; kinds?: OfflineKind[] }[] = [
  { id: "all" },
  { id: "pages", kinds: ["page", "text"] },
  { id: "pictures", kinds: ["picture"] },
  { id: "videos", kinds: ["video"] },
  { id: "files", kinds: ["file"] },
];

/** PROPOSAL, option B: every offline copy in one place, by kind. */
const Page: NextPageWithLayout = () => {
  const { t } = useTranslation();
  const option = useOfflineOption();
  const { data, isLoading, isLoadingError, refetch } = useOfflineCopies();

  const [viewMode, setViewMode] = useState<ViewMode>(
    (localStorage.getItem("viewMode") as ViewMode) || ViewMode.List
  );
  const [tab, setTab] = useState(TABS[0]);
  const [collectionId, setCollectionId] = useState<number>();

  const { data: offline } = useCollectionOffline(collectionId);
  const permissions = usePermissions(collectionId as number);

  const collections = useMemo(() => {
    const byId = new Map<number, string>();
    for (const { collection } of data?.links ?? [])
      byId.set(collection.id as number, collection.name);
    return Array.from(byId).sort(([, a], [, b]) => a.localeCompare(b));
  }, [data]);

  const inCollection = (data?.links ?? []).filter(
    (link) => !collectionId || link.collection.id === collectionId
  );
  const ofTab = ({ kinds }: (typeof TABS)[number]) =>
    inCollection.filter(
      (link) => !kinds || (link.offline && kinds.includes(link.offline.kind))
    );
  const links = ofTab(tab);

  if (!option) return null;

  return (
    <div className="p-5 flex flex-col gap-4 w-full">
      <div className="flex justify-between items-center gap-3">
        <PageHeader
          icon="bi-hdd"
          title={t("offline")}
          description={t("offline_desc")}
        />
        <ViewDropdown viewMode={viewMode} setViewMode={setViewMode} />
      </div>

      {data && data.links.length > 0 && (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <select
              aria-label={t("collections")}
              className="select select-bordered select-sm bg-base-200 w-full sm:w-60"
              value={collectionId ?? ""}
              onChange={(e) =>
                setCollectionId(Number(e.target.value) || undefined)
              }
            >
              <option value="">{t("offline_all_collections")}</option>
              {collections.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
            {!collectionId && (
              <div className="flex-1 sm:max-w-xs sm:ml-auto">
                <SpaceBar space={data.space} />
              </div>
            )}
          </div>

          {collectionId && offline && (
            <OfflineBar
              key={collectionId}
              collectionId={collectionId}
              name={collections.find(([id]) => id === collectionId)?.[1] ?? ""}
              offline={offline}
              canChange={permissions === true}
            />
          )}

          <div className="flex gap-1 overflow-x-auto" role="tablist">
            {TABS.map((each) => (
              <button
                key={each.id}
                type="button"
                role="tab"
                aria-selected={tab === each}
                onClick={() => setTab(each)}
                className={cn(
                  "px-3 py-1.5 rounded-lg text-sm whitespace-nowrap",
                  tab === each
                    ? "bg-primary/20 font-semibold"
                    : "hover:bg-neutral/20"
                )}
              >
                {t(`offline_${each.id}`)}{" "}
                <span className="text-neutral font-normal">
                  {ofTab(each).length}
                </span>
              </button>
            ))}
          </div>

          <OfflineMode.Provider value={true}>
            <Links key={tab.id} links={links} layout={viewMode} useData={{}} />
          </OfflineMode.Provider>
          {!links.length && (
            <p className="text-neutral text-center py-10">
              {t("offline_nothing_here")}
            </p>
          )}
        </>
      )}

      {isLoading && <div className="skeleton h-40 w-full" />}
      {isLoadingError && <LoadFailed onRetry={() => refetch()} />}
      {data?.links.length === 0 && (
        <div className="text-center py-20">
          <i className="bi-hdd text-primary text-6xl" />
          <p className="text-lg mt-4">{t("offline_empty")}</p>
          <p className="text-neutral text-sm">{t("offline_empty_desc")}</p>
        </div>
      )}
    </div>
  );
};

Page.getLayout = function getLayout(page: ReactElement<any>) {
  return <MainLayout>{page}</MainLayout>;
};

export default Page;

export { getServerSideProps };
