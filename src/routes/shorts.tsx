import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useRef } from "react";
import { Clapperboard } from "lucide-react";
import { Page } from "@/components/lg";
import { postIsShort, useRatios } from "@/components/PostView";
import { ShortsPlayer } from "@/components/Shorts";
import { asPostList } from "@/lib/safe-data";
import { postsQuery } from "@/lib/posts-query";
import { hourSeed, mixFeed } from "@/lib/feed-mix";
import { shareLink } from "@/lib/share";
import type { PostT } from "@/lib/posts";

export const Route = createFileRoute("/shorts")({
  // Loaded in the browser from static feed files; the server never fetches or renders feed data.
  ssr: false,
  head: () => ({
    links: [{ rel: "canonical", href: "https://loopgramchannel.com/shorts" }],
    meta: [
      { property: "og:url", content: "https://loopgramchannel.com/shorts" },
      { title: "Trending Shorts — LoopgramChannel" },
      {
        name: "description",
        content:
          "Browse viral, funny and trending Shorts on LoopgramChannel — new clips every hour.",
      },
      { property: "og:title", content: "Trending Shorts — LoopgramChannel" },
      {
        property: "og:description",
        content:
          "Browse viral, funny and trending Shorts on LoopgramChannel — new clips every hour.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(postsQuery),
  component: ShortsPage,
});

function ShortsPage() {
  const data = asPostList(useSuspenseQuery(postsQuery).data);
  const ratios = useRatios(data.map((p) => p.videoUrl));
  // Once watching starts, background ratio checks must not reorder the reel.
  const frozen = useRef<PostT[] | null>(null);
  if (!frozen.current) {
    const shorts = mixFeed(data, hourSeed()).filter((p) => postIsShort(p, ratios));
    if (shorts.length) frozen.current = shorts;
  }
  const shorts = frozen.current ?? [];
  const first = shorts[0];
  if (!first) {
    return (
      <Page>
        <div className="mx-auto flex max-w-md flex-col items-center gap-4 px-6 py-20 text-center">
          <div className="grid h-20 w-20 place-items-center rounded-full bg-gradient-primary shadow-glow">
            <Clapperboard className="h-9 w-9 text-primary-foreground" />
          </div>
          <h1 className="text-2xl font-bold">No Shorts yet</h1>
          <p className="text-sm text-muted-foreground">
            Vertical videos will show up here as soon as they're posted.
          </p>
          <Link
            to="/"
            className="rounded-full bg-primary px-5 py-2 font-semibold text-primary-foreground"
          >
            Browse videos
          </Link>
        </div>
      </Page>
    );
  }
  return (
    <ShortsPlayer
      shorts={shorts}
      startId={first.id}
      onShare={(post) => {
        shareLink({
          title: post.title,
          text: `Watch ${post.title || "this"} on LoopgramChannel`,
          url: `${location.origin}/post/${post.id}`,
        });
      }}
    />
  );
}
