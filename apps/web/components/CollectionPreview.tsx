import { useState } from "react";
import Image from "next/image";
import {
  ArchivedFormat,
  CollectionIncludingMembersAndLinkCount,
  CollectionLinkPreview,
  LinkIncludingShortenedCollectionAndTags,
} from "@linkwarden/types/global";
import { isVideoLink } from "@linkwarden/lib/isVideoLink";
import { cn } from "@/lib/utils";
import LinkIcon from "./LinkViews/LinkComponents/LinkIcon";
import LinkPlaceholder from "./LinkViews/LinkComponents/LinkPlaceholder";

/** The newest links of a collection, as the pictures on top of its card. */
export default function CollectionPreview({
  collection,
}: {
  collection: CollectionIncludingMembersAndLinkCount;
}) {
  const links = collection.previews ?? [];
  const more = (collection._count?.links ?? 0) - links.length;

  if (links.length === 0)
    return (
      <div
        className="h-36 flex items-center justify-center"
        style={{ backgroundColor: `${collection.color}18` }}
      >
        <i
          className="bi-folder text-5xl opacity-60"
          style={{ color: collection.color }}
        ></i>
      </div>
    );

  // One fills the strip, two share it, and of three the first is large
  const large = links.length > 2;

  return (
    <div
      className={cn(
        "h-36 grid gap-0.5",
        links.length === 2 && "grid-cols-2",
        large && "grid-cols-3 grid-rows-2"
      )}
    >
      {links.map((link, i) => (
        <Picture
          key={`${link.id}-${link.updatedAt}`}
          link={link}
          more={i === links.length - 1 ? more : 0}
          className={large && i === 0 ? "col-span-2 row-span-2" : undefined}
        />
      ))}
    </div>
  );
}

function Picture({
  link,
  more,
  className,
}: {
  link: CollectionLinkPreview;
  more: number;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  const hasPicture = !!link.preview && link.preview !== "unavailable";
  // What the two components below read is all in a preview
  const asLink = link as unknown as LinkIncludingShortenedCollectionAndTags;

  return (
    <div className={cn("relative overflow-hidden bg-base-300", className)}>
      {hasPicture && !failed ? (
        <Image
          src={`/api/v1/archives/${link.id}?format=${ArchivedFormat.jpeg}&preview=true&updatedAt=${link.updatedAt}`}
          alt=""
          fill
          unoptimized
          draggable="false"
          className="object-cover select-none"
          onError={() => setFailed(true)}
        />
      ) : (
        <>
          <LinkPlaceholder link={asLink} className="w-full h-full" />
          <div className="absolute inset-0 flex items-center justify-center">
            <LinkIcon link={asLink} />
          </div>
        </>
      )}
      {more > 0 ? (
        <div className="absolute inset-0 z-10 bg-black/55 text-white flex items-center justify-center text-lg font-semibold">
          +{more}
        </div>
      ) : (
        hasPicture &&
        !failed &&
        isVideoLink(link.url) && (
          <div className="absolute inset-0 flex items-center justify-center">
            <i className="bi-play-circle-fill text-white text-2xl drop-shadow-lg"></i>
          </div>
        )
      )}
    </div>
  );
}
