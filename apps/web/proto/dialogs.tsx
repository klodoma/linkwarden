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
