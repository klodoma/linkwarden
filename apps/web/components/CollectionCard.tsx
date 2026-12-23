import Link from "next/link";
import { CollectionIncludingMembersAndLinkCount } from "@linkwarden/types/global";
import React, { useState } from "react";
import CollectionPreview from "./CollectionPreview";
import ProfilePhoto from "./ProfilePhoto";
import usePermissions from "@/hooks/usePermissions";
import EditCollectionModal from "./ModalContent/EditCollectionModal";
import EditCollectionSharingModal from "./ModalContent/EditCollectionSharingModal";
import DeleteCollectionModal from "./ModalContent/DeleteCollectionModal";
import { useTranslation } from "next-i18next";
import toast from "react-hot-toast";
import ConfirmationModal from "./ConfirmationModal";
import { usePublicUser, useUser } from "@linkwarden/router/user";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { Button } from "./ui/button";

export default function CollectionCard({
  collection,
}: {
  collection: CollectionIncludingMembersAndLinkCount;
}) {
  const { t } = useTranslation();
  const { data: user } = useUser();

  const formattedDate = new Date(collection.createdAt as string).toLocaleString(
    t("locale"),
    {
      year: "numeric",
      month: "short",
      day: "numeric",
    }
  );

  const permissions = usePermissions(collection.id as number);

  const isOwner = !!user && collection.ownerId === user.id;

  const { data: publicOwner } = usePublicUser(
    user && !isOwner ? (collection.ownerId as number) : undefined
  );

  const collectionOwner = isOwner ? user : publicOwner;

  const [editCollectionModal, setEditCollectionModal] = useState(false);
  const [editCollectionSharingModal, setEditCollectionSharingModal] =
    useState(false);
  const [deleteCollectionModal, setDeleteCollectionModal] = useState(false);
  const [refreshCollectionModal, setRefreshCollectionModal] = useState(false);

  const refreshCollection = async () => {
    const load = toast.loading(t("sending_request"));

    const response = await fetch(`/api/v1/collections/${collection.id}/archive`, {
      method: "PUT",
    });

    const data = await response.json();
    toast.dismiss(load);

    if (response.ok) {
      toast.success(t("links_are_being_represerved"));
    } else {
      toast.error(data.response);
    }
  };

  return (
    <div className="relative h-full">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="absolute top-2 right-2 z-20 bg-base-100/85 hover:bg-base-100"
          >
            <i title="More" className="bi-three-dots text-xl" />
          </Button>
        </DropdownMenuTrigger>

        <DropdownMenuContent
          sideOffset={4}
          side="bottom"
          align="end"
          className="z-[30]"
        >
          {permissions === true && (
            <DropdownMenuItem onSelect={() => setEditCollectionModal(true)}>
              <i className="bi-pencil-square" />
              {t("edit_collection_info")}
            </DropdownMenuItem>
          )}

          <DropdownMenuItem
            onSelect={() => setEditCollectionSharingModal(true)}
          >
            <i className="bi-globe" />
            {permissions === true ? t("share_and_collaborate") : t("view_team")}
          </DropdownMenuItem>

          {(permissions === true || permissions?.canUpdate) && (
            <DropdownMenuItem onSelect={() => setRefreshCollectionModal(true)}>
              <i className="bi-arrow-clockwise" />
              {t("refresh")}
            </DropdownMenuItem>
          )}

          <DropdownMenuSeparator />

          <DropdownMenuItem
            onSelect={() => setDeleteCollectionModal(true)}
            className="text-error"
          >
            {permissions === true ? (
              <>
                <i className="bi-trash" />
                {t("delete_collection")}
              </>
            ) : (
              <>
                <i className="bi-box-arrow-left" />
                {t("leave_collection")}
              </>
            )}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <div
        className="flex items-center absolute bottom-3 left-3 z-10 px-1 py-1 rounded-full cursor-pointer hover:bg-base-content/20 transition-colors duration-200"
        onClick={() => setEditCollectionSharingModal(true)}
      >
        {collectionOwner?.id && (
          <ProfilePhoto
            src={collectionOwner.image || undefined}
            name={collectionOwner.name}
          />
        )}
        {collection.members
          .sort((a, b) => (a.userId as number) - (b.userId as number))
          .map((e, i) => {
            return (
              <ProfilePhoto
                key={i}
                src={e.user.image ? e.user.image : undefined}
                name={e.user.name}
                className="-ml-3"
              />
            );
          })
          .slice(0, 3)}
        {collection.members.length - 3 > 0 && (
          <div className={`avatar drop-shadow-md placeholder -ml-3`}>
            <div className="bg-base-100 text-neutral rounded-full w-8 h-8 ring-2 ring-neutral-content">
              <span>+{collection.members.length - 3}</span>
            </div>
          </div>
        )}
      </div>
      <Link
        href={`/collections/${collection.id}`}
        className="h-full flex flex-col rounded-2xl overflow-hidden bg-base-200 shadow-md hover:shadow-none transition-shadow duration-200 border border-neutral-content"
      >
        <CollectionPreview collection={collection} />
        <div
          className="h-1 shrink-0"
          style={{ backgroundColor: collection.color }}
        ></div>
        <div className="p-3 grow flex flex-col justify-between gap-2">
          <p className="text-lg leading-snug break-words line-clamp-2">
            {collection.name}
          </p>

          {/* Wraps beside the people, which lie over the bottom left corner */}
          <div
            className="min-h-10 flex flex-wrap-reverse justify-end content-center items-center gap-x-3"
            style={{
              paddingLeft: 40 + 20 * Math.min(collection.members.length, 4),
            }}
          >
            <p className="font-bold text-xs text-neutral flex gap-1 items-center whitespace-nowrap">
              <i className="bi-calendar3"></i>
              {formattedDate}
            </p>
            <div className="font-bold text-sm flex gap-1 items-center">
              {collection.isPublic && (
                <i
                  className="bi-globe2 drop-shadow text-neutral"
                  title={t("collection_publicly_shared")}
                ></i>
              )}
              <i
                className="bi-link-45deg text-lg text-neutral"
                title={t("links")}
              ></i>
              {collection._count && collection._count.links}
            </div>
          </div>
        </div>
      </Link>
      {editCollectionModal && (
        <EditCollectionModal
          onClose={() => setEditCollectionModal(false)}
          activeCollection={collection}
        />
      )}
      {editCollectionSharingModal && (
        <EditCollectionSharingModal
          onClose={() => setEditCollectionSharingModal(false)}
          activeCollection={collection}
        />
      )}
      {refreshCollectionModal && (
        <ConfirmationModal
          toggleModal={() => setRefreshCollectionModal(false)}
          onConfirmed={refreshCollection}
          title={t("refresh_collection")}
        >
          <p className="mb-5">{t("refresh_collection_confirmation_desc")}</p>
        </ConfirmationModal>
      )}
      {deleteCollectionModal && (
        <DeleteCollectionModal
          onClose={() => setDeleteCollectionModal(false)}
          activeCollection={collection}
        />
      )}
    </div>
  );
}
