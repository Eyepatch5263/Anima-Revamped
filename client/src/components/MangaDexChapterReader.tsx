/** Shared MangaDex chapter dropdown, quality switcher, local progress persistence, and page viewer. */
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, BookOpenText, CircleAlert, LoaderCircle, Settings2 } from "lucide-react";
import { getMangaDexLastReadChapter, resolveMangaDexLastReadChapter, saveMangaDexLastReadChapter } from "@/lib/mangaDexReadingProgress";
import { trpc } from "@/lib/trpc";
import "./MangaDexChapterReader.css";

export type ReaderQuality = "data-saver" | "data";
export type ReaderChapter = {
  id: string;
  chapter: string;
  volume: string | null;
  title: string | null;
  language: string;
  pages: number;
  publishedAt: string | null;
};

export type ReaderMangaSource = {
  id: string;
  title: string;
  coverUrl: string | null;
  status: string;
  authors: string[];
  tags: string[];
};

export function shortDate(value: string | null) {
  return value ? new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(new Date(value)) : "Date unavailable";
}

export function chapterLabel(chapter: Pick<ReaderChapter, "chapter" | "volume" | "title">) {
  return `${chapter.volume ? `Vol. ${chapter.volume} · ` : ""}Ch. ${chapter.chapter}${chapter.title ? ` — ${chapter.title}` : ""}`;
}

export function MangaDexChapterReader({
  manga,
  chapters,
  anilistId,
  displayTitle,
  displayCoverUrl,
  showTitleHeader = true,
}: {
  manga: ReaderMangaSource;
  chapters: ReaderChapter[];
  anilistId?: number;
  displayTitle?: string;
  displayCoverUrl?: string | null;
  showTitleHeader?: boolean;
}) {
  const [selectedChapterId, setSelectedChapterId] = useState<string | null>(null);
  const [quality, setQuality] = useState<ReaderQuality>("data-saver");
  const [resumedChapterId, setResumedChapterId] = useState<string | null>(null);

  useEffect(() => {
    setSelectedChapterId(null);
    setResumedChapterId(null);
  }, [manga.id]);

  useEffect(() => {
    if (!manga.id || !chapters.length || selectedChapterId) return;
    const savedChapterId = getMangaDexLastReadChapter(manga.id);
    const chapterId = resolveMangaDexLastReadChapter(chapters, savedChapterId);
    const savedChapterIsAvailable = savedChapterId === chapterId;
    setResumedChapterId(savedChapterIsAvailable ? savedChapterId : null);
    setSelectedChapterId(chapterId);
  }, [chapters, manga.id, selectedChapterId]);

  const selectedChapter = chapters.find((chapter) => chapter.id === selectedChapterId) || null;

  useEffect(() => {
    if (!manga.id || !selectedChapterId || !selectedChapter) return;
    saveMangaDexLastReadChapter(manga.id, selectedChapterId, {
      title: displayTitle || manga.title,
      chapterLabel: chapterLabel(selectedChapter),
      coverUrl: displayCoverUrl || manga.coverUrl || undefined,
      ...(anilistId ? { anilistId } : {}),
    });
  }, [anilistId, displayCoverUrl, displayTitle, manga.coverUrl, manga.id, manga.title, selectedChapter, selectedChapterId]);

  const manifestInput = useMemo(
    () => ({ chapterId: selectedChapterId || "00000000-0000-4000-8000-000000000000", quality }),
    [quality, selectedChapterId],
  );
  const manifest = trpc.mangaDex.manifest.useQuery(manifestInput, {
    enabled: Boolean(selectedChapterId),
    staleTime: 12 * 60_000,
    refetchOnWindowFocus: false,
  });
  const pageIndexes = useMemo(() => Array.from({ length: manifest.data?.pageCount || 0 }, (_, index) => index), [manifest.data?.pageCount]);

  const selectChapter = (id: string) => {
    setSelectedChapterId(id);
    setResumedChapterId(null);
  };

  const activeChapterIndex = chapters.findIndex((chapter) => chapter.id === selectedChapterId);
  const stepChapter = (direction: -1 | 1) => {
    const next = chapters[activeChapterIndex + direction];
    if (next) {
      selectChapter(next.id);
      window.requestAnimationFrame(() => document.getElementById("md-active-pages")?.scrollIntoView({ behavior: "smooth", block: "start" }));
    }
  };

  return (
    <>
      {showTitleHeader && (
        <header className="md-title-file">
          <div>{manga.coverUrl ? <img src={manga.coverUrl} alt="" referrerPolicy="no-referrer" /> : <i />}</div>
          <div>
            <p className="section-heading__eyebrow">MangaDex file · {manga.status}</p>
            <h2>{displayTitle || manga.title}</h2>
            <p>{manga.authors.length ? `By ${manga.authors.join(", ")}` : "Creator credit unavailable"}</p>
            <span>{manga.tags.slice(0, 4).join(" · ")}</span>
          </div>
        </header>
      )}
      {chapters.length ? (
        <>
          <div className="md-chapter-bar">
            <div>
              <label htmlFor="md-chapter-select">Chapter ({chapters.length} available)</label>
              <select id="md-chapter-select" value={selectedChapterId || ""} onChange={(event) => selectChapter(event.target.value)}>
                {chapters.map((chapter) => <option key={chapter.id} value={chapter.id}>{chapterLabel(chapter)}</option>)}
              </select>
            </div>
            <div className="md-quality">
              <span><Settings2 size={14} /> Image quality</span>
              <button type="button" className={quality === "data-saver" ? "is-active" : ""} onClick={() => setQuality("data-saver")}>Data saver</button>
              <button type="button" className={quality === "data" ? "is-active" : ""} onClick={() => setQuality("data")}>Original</button>
            </div>
            <p className="md-chapter-summary">
              <span>{selectedChapter ? `${selectedChapter.pages} pages · ${shortDate(selectedChapter.publishedAt)}` : "Choose a chapter"}</span>

            </p>
          </div>
          <section id="md-active-pages" className="md-reader-pages-section" aria-labelledby="active-pages-title">
            <div className="md-reader-pages-section__heading">
              <div>
                <p className="section-heading__eyebrow">Open chapter</p>
                <h3 id="active-pages-title">{selectedChapter ? chapterLabel(selectedChapter) : "Select a chapter"}</h3>
              </div>
              <div className="md-reader-inline-nav">
                <button type="button" onClick={() => stepChapter(-1)} disabled={activeChapterIndex <= 0}><ArrowLeft size={15} /> Prev</button>
                <button type="button" onClick={() => stepChapter(1)} disabled={activeChapterIndex === chapters.length - 1}>Next <ArrowRight size={15} /></button>
              </div>
            </div>
            {manifest.isLoading ? (
              <div className="md-page-loader"><LoaderCircle className="spin-icon" size={25} /><span>Receiving page manifest from MangaDex…</span></div>
            ) : manifest.error ? (
              <div className="md-reader-error"><CircleAlert size={25} /><p>{manifest.error.message}</p></div>
            ) : (
              <div className="md-pages" aria-live="polite">
                {pageIndexes.map((index) => (
                  <figure className="md-page" key={index}>
                    <span>PAGE {String(index + 1).padStart(2, "0")}</span>
                    <img
                      src={`/api/mangadex/page/${selectedChapterId}/${index}?quality=${quality}`}
                      alt={`Page ${index + 1} of ${displayTitle || manga.title}, ${selectedChapter ? chapterLabel(selectedChapter) : "selected chapter"}`}
                      loading={index < 2 ? "eager" : "lazy"}
                      onError={(event) => event.currentTarget.closest("figure")?.classList.add("is-unavailable")}
                    />
                    <figcaption>Source page {index + 1} of {pageIndexes.length}</figcaption>
                  </figure>
                ))}
              </div>
            )}
          </section>
        </>
      ) : (
        <div className="md-reader-error"><BookOpenText size={28} /><p>No readable English chapters are currently available for this title.</p></div>
      )}
      <footer className="md-reader-controls">
        <button type="button" onClick={() => stepChapter(-1)} disabled={activeChapterIndex <= 0}><ArrowLeft size={17} /> Previous chapter</button>
        <span>{selectedChapter ? chapterLabel(selectedChapter) : "Select a chapter"}</span>
        <button type="button" onClick={() => stepChapter(1)} disabled={!chapters.length || activeChapterIndex === chapters.length - 1}>Next chapter <ArrowRight size={17} /></button>
      </footer>
    </>
  );
}
