import { ReactNode } from "react";
import {
  CollectionIncludingMembersAndLinkCount,
  LinkIncludingShortenedCollectionAndTags,
} from "@linkwarden/types/global";
import ConfirmationModal from "@/components/ConfirmationModal";
import BulkDeleteLinksModal from "@/components/ModalContent/BulkDeleteLinksModal";
import BulkEditLinksModal from "@/components/ModalContent/BulkEditLinksModal";
import DangerousLinkWarningModal from "@/components/ModalContent/DangerousLinkWarningModal";
import DeleteCollectionModal from "@/components/ModalContent/DeleteCollectionModal";
import DeleteLinkModal from "@/components/ModalContent/DeleteLinkModal";
import EditCollectionModal from "@/components/ModalContent/EditCollectionModal";
import EditCollectionSharingModal from "@/components/ModalContent/EditCollectionSharingModal";
import LinkModal from "@/components/ModalContent/LinkModal";
import NewCollectionModal from "@/components/ModalContent/NewCollectionModal";
import NewLinkModal from "@/components/ModalContent/NewLinkModal";
import NewTagModal from "@/components/ModalContent/NewTagModal";
import SearchModal from "@/components/ModalContent/SearchModal";
import UploadFileModal from "@/components/ModalContent/UploadFileModal";
import {
  OfflineReasonModal,
  OfflineVideoModal,
} from "@/components/Offline/OfflineDialogs";
import OfflineDownloadModal from "@/components/Offline/OfflineDownloadModal";
import OfflineSettingsModal from "@/components/Offline/OfflineSettingsModal";
import type {
  CollectionOffline,
  OfflineReason,
} from "@/components/Offline/offline";

type Context = {
  close: () => void;
  collection: CollectionIncludingMembersAndLinkCount;
  // A collection with another member
  shared: CollectionIncludingMembersAndLinkCount;
  link: LinkIncludingShortenedCollectionAndTags;
};

type Dialog = {
  id: string;
  title: string;
  render: (context: Context) => ReactNode;
};

const linkModal =
  (activeMode: "view" | "edit") =>
  // eslint-disable-next-line react/display-name
  ({ close, link }: Context) => (
    <LinkModal
      link={link}
      activeMode={activeMode}
      onClose={close}
      onDelete={close}
      onPin={() => {}}
      onUpdateArchive={() => {}}
      onOpenScriptLink={() => {}}
    />
  );

const MB = 1_000_000;

/** A collection's offline copies, as the dialogs and the catalogue show them. */
export const offlineState = (
  change: Partial<CollectionOffline> = {}
): CollectionOffline => ({
  enabled: true,
  includeSubcollections: true,
  through: null,
  subcollections: 2,
  saved: 18,
  waiting: 0,
  failed: 0,
  linkOnly: 0,
  bytes: 41 * MB,
  estimate: {
    own: {
      links: 12,
      bytes: 23 * MB,
      kinds: [{ kind: "page", links: 12, bytes: 23 * MB }],
    },
    all: {
      links: 20,
      bytes: 41 * MB,
      kinds: [
        { kind: "page", links: 14, bytes: 34 * MB },
        { kind: "picture", links: 3, bytes: 1.2 * MB },
        { kind: "file", links: 1, bytes: 5.8 * MB },
        { kind: "video", links: 2, bytes: 0 },
      ],
    },
  },
  space: { used: 3200 * MB, limit: 20_000 * MB, free: 52_000 * MB },
  ...change,
});

const offlineSettings =
  (change: Partial<CollectionOffline>) =>
  // eslint-disable-next-line react/display-name
  ({ close, collection }: Context) => (
    <OfflineSettingsModal
      collectionId={collection.id as number}
      offline={offlineState(change)}
      onClose={close}
    />
  );

const offlineReason =
  (reason: OfflineReason) =>
  // eslint-disable-next-line react/display-name
  ({ close, link }: Context) => (
    <OfflineReasonModal
      link={{
        ...link,
        offline: {
          state: "failed",
          kind: reason === "video" ? "video" : "page",
          bytes: 0,
          reason,
        },
      }}
      onClose={close}
    />
  );

export const DIALOGS: Dialog[] = [
  {
    id: "new-link",
    title: "New link",
    render: ({ close }) => <NewLinkModal onClose={close} />,
  },
  { id: "link", title: "Link details", render: linkModal("view") },
  {
    id: "edit-link",
    title: "Link details, editing",
    render: linkModal("edit"),
  },
  {
    id: "delete-link",
    title: "Delete a link",
    render: ({ close, link }) => (
      <DeleteLinkModal onClose={close} activeLink={link} />
    ),
  },
  {
    id: "edit-links",
    title: "Edit several links",
    render: ({ close }) => <BulkEditLinksModal onClose={close} />,
  },
  {
    id: "delete-links",
    title: "Delete several links",
    render: ({ close }) => <BulkDeleteLinksModal onClose={close} />,
  },
  {
    id: "script-link",
    title: "Warning before a script link",
    render: ({ close }) => (
      <DangerousLinkWarningModal
        onClose={close}
        url="javascript:alert('made up')"
      />
    ),
  },
  {
    id: "upload-file",
    title: "Upload a file",
    render: ({ close }) => <UploadFileModal onClose={close} />,
  },
  {
    id: "new-collection",
    title: "New collection",
    render: ({ close }) => <NewCollectionModal onClose={close} />,
  },
  {
    id: "new-subcollection",
    title: "New collection inside another",
    render: ({ close, collection }) => (
      <NewCollectionModal onClose={close} parent={collection} />
    ),
  },
  {
    id: "edit-collection",
    title: "Edit a collection",
    render: ({ close, collection }) => (
      <EditCollectionModal onClose={close} activeCollection={collection} />
    ),
  },
  {
    id: "share-collection",
    title: "Share a collection",
    render: ({ close, shared }) => (
      <EditCollectionSharingModal onClose={close} activeCollection={shared} />
    ),
  },
  {
    id: "delete-collection",
    title: "Delete a collection",
    render: ({ close, collection }) => (
      <DeleteCollectionModal onClose={close} activeCollection={collection} />
    ),
  },
  {
    id: "offline-on",
    title: "Offline copies: switch on",
    render: offlineSettings({ enabled: false, includeSubcollections: false }),
  },
  {
    id: "offline-full",
    title: "Offline copies: not enough space",
    render: offlineSettings({
      enabled: false,
      space: { used: 19_980 * MB, limit: 20_000 * MB, free: 52_000 * MB },
    }),
  },
  {
    id: "offline-settings",
    title: "Offline copies: settings, and switch off",
    render: offlineSettings({}),
  },
  {
    id: "offline-through",
    title: "Offline copies: through the collection above",
    render: offlineSettings({
      enabled: false,
      through: { id: 1, name: "Recipes" },
    }),
  },
  {
    id: "offline-login",
    title: "Offline copies: a page behind a login",
    render: offlineReason("login"),
  },
  {
    id: "offline-gone",
    title: "Offline copies: a page that is gone",
    render: offlineReason("gone"),
  },
  {
    id: "offline-video",
    title: "Offline copies: a video that is not saved",
    render: offlineReason("video"),
  },
  {
    id: "offline-play",
    title: "Offline copies: a saved video (player without a film)",
    render: ({ close, link }) => (
      <OfflineVideoModal link={link} onClose={close} />
    ),
  },
  {
    id: "offline-download",
    title: "Offline copies: download",
    render: ({ close, collection }) => (
      <OfflineDownloadModal
        collectionId={collection.id as number}
        name={collection.name}
        offline={offlineState({ failed: 2 })}
        onClose={close}
      />
    ),
  },
  {
    id: "new-tag",
    title: "New tag",
    render: ({ close }) => <NewTagModal onClose={close} />,
  },
  {
    id: "search",
    title: "Search",
    render: ({ close }) => <SearchModal onClose={close} />,
  },
  {
    id: "confirm",
    title: "Confirmation",
    render: ({ close }) => (
      <ConfirmationModal
        title="Refresh this collection"
        toggleModal={close}
        onConfirmed={() => {}}
      >
        <p>Every link in it is saved again.</p>
      </ConfirmationModal>
    ),
  },
];
