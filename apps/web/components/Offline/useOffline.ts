import { createContext, useContext, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/router";
import { useConfig } from "@linkwarden/router/config";
import {
  CollectionOffline,
  formatOf,
  OfflineLink,
  OfflineSpace,
} from "./offline";

const POLL_INTERVAL = 2000;

const ask = async (path: string, method = "GET", body?: unknown) => {
  const response = await fetch(path, {
    method,
    ...(body !== undefined && {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.response);
  return data.response;
};

/**
 * PROPOSAL: how copies are opened, for the owner to choose. "switch" is the
 * switch Online / Offline in the collection, "menu" the place of its own in the
 * menu. Undefined everywhere but in the prototype, where nothing of this shows.
 */
export const useOfflineOption = () => {
  const { data: config } = useConfig();
  return (config as { OFFLINE_OPTION?: "switch" | "menu" } | undefined)
    ?.OFFLINE_OPTION;
};

export const useCollectionOffline = (collectionId?: number) => {
  const option = useOfflineOption();

  return useQuery<CollectionOffline>({
    queryKey: ["offline", "collection", collectionId],
    enabled: Boolean(option && collectionId),
    queryFn: () => ask(`/api/v1/collections/${collectionId}/offline`),
    refetchInterval: (query) =>
      query.state.data?.waiting ? POLL_INTERVAL : false,
  });
};

export const useOfflineCopies = () =>
  useQuery<{ links: OfflineLink[]; space: OfflineSpace }>({
    queryKey: ["offline", "all"],
    enabled: Boolean(useOfflineOption()),
    queryFn: () => ask("/api/v1/offline"),
  });

const useRefresh = () => {
  const client = useQueryClient();
  return () =>
    Promise.all(
      ["offline", "links", "link", "dashboardData"].map((key) =>
        client.invalidateQueries({ queryKey: [key] })
      )
    );
};

export type OfflineChoice = {
  enabled: boolean;
  includeSubcollections: boolean;
  /** Only when switching off. */
  deleteCopies?: boolean;
};

export const useSetCollectionOffline = (collectionId: number) => {
  const onSuccess = useRefresh();
  return useMutation({
    mutationFn: (choice: OfflineChoice) =>
      ask(`/api/v1/collections/${collectionId}/offline`, "PUT", choice),
    onSuccess,
  });
};

/** Tries again, or takes a file of the person's own as the copy. */
export const useRetryOffline = (linkId: number) => {
  const onSuccess = useRefresh();
  return useMutation({
    mutationFn: (file?: { kind: "picture" | "video"; bytes: number }) =>
      ask(`/api/v1/links/${linkId}/offline`, "POST", file ?? {}),
    onSuccess,
  });
};

export type OfflineDownload = {
  state: "preparing" | "ready";
  progress: number;
  bytes: number;
};

export const useOfflineDownload = (collectionId: number, started: boolean) =>
  useQuery<OfflineDownload>({
    queryKey: ["offline", "download", collectionId],
    enabled: started,
    gcTime: 0,
    queryFn: () => ask(`/api/v1/collections/${collectionId}/offline/download`),
    refetchInterval: (query) =>
      query.state.data?.state === "ready" ? false : 700,
  });

/** Whether a click on a link opens its saved copy instead of the original. */
export const OfflineMode = createContext(false);

export type OfflineDialog = "reason" | "video";

/** The state of a link's copy, and what a click on the link does with it. */
export const useLinkOffline = (link: OfflineLink) => {
  const mode = useContext(OfflineMode);
  const isPublic = useRouter().pathname.startsWith("/public");
  const [dialog, setDialog] = useState<OfflineDialog | null>(null);

  const copy = link.offline;

  const openCopy = () => {
    if (copy?.state !== "saved") return setDialog("reason");

    const format = formatOf(link);
    if (format === null) return setDialog("video");

    window.open(
      `${isPublic ? "/public" : ""}/preserved/${link.id}?format=${format}`,
      "_blank"
    );
  };

  return {
    copy,
    dialog,
    openCopy,
    close: () => setDialog(null),
    /** Set while the collection is shown offline. */
    onClick: mode && copy ? openCopy : undefined,
    missing: mode && copy !== undefined && copy.state !== "saved",
  };
};

export type LinkOfflineState = ReturnType<typeof useLinkOffline>;
