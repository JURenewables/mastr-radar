// A short explainer video with burned-in captions. Loads nothing until played.
export const VIDEOS = {
  intro: {
    src: "/video/wattlas-intro.mp4",
    poster: "/video/wattlas-intro.jpg",
    title: "Wattlas: what it does and how it was built",
    text: "What it is, how we read a wind auction, the competition and execution speed, and how it was built.",
    duration: "3:29",
  },
  wind: {
    src: "/video/wattlas-wind-deep-dive.mp4",
    poster: "/video/wattlas-wind-deep-dive.jpg",
    title: "Deep dive: how we read a wind auction",
    text: "From the official results to turbines, developers, wind, the correction factor, costs and returns.",
    duration: "3:05",
  },
} as const;

export function VideoCard({ id, dark = false, compact = false, brief = false }: { id: keyof typeof VIDEOS; dark?: boolean; compact?: boolean; brief?: boolean }) {
  const v = VIDEOS[id];
  return (
    <figure className={`overflow-hidden rounded-[20px] border ${dark ? "border-white/12 bg-white/[0.06]" : "border-rule bg-surface"}`}>
      <video
        className="aspect-video w-full bg-black"
        controls
        playsInline
        preload="none"
        poster={v.poster}
        aria-label={`${v.title} (video with captions)`}
      >
        <source src={v.src} type="video/mp4" />
        <a href={v.src}>Download the video</a>
      </video>
      {!compact && (
        <figcaption className={brief ? "px-4 py-3" : "p-4 sm:p-5"}>
          <p className="font-bold">
            {v.title} <span className={`figures ml-1 text-sm font-semibold ${dark ? "text-brand-muted" : "text-ink-muted"}`}>{v.duration}</span>
          </p>
          {!brief && <p className={`mt-1 text-sm ${dark ? "text-brand-muted" : "text-ink-muted"}`}>{v.text} Captions are built in.</p>}
        </figcaption>
      )}
    </figure>
  );
}
