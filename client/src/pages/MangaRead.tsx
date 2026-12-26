/**
 * Midnight Editorial reading room for /manga/:id/read:
 * fetches metadata from AniList, serves readable chapters via MangaDex, and falls back to AniList when unavailable.
 */
import { useMemo } from "react";
import { ArrowLeft, ArrowUpRight, BookOpenText, CircleAlert, ExternalLink, LoaderCircle } from "lucide-react";
import { Link, useRoute } from "wouter";
import { MangaDexChapterReader } from "@/components/MangaDexChapterReader";
import { type MangaDetail, useMangaDetail } from "@/hooks/useMangaDetail";
import { trpc } from "@/lib/trpc";
import "./MangaRead.css";

const BRAND_MARK = "/anima-brand-mark_e15d6eac.png";

function titleOf(manga: MangaDetail) {
  return manga.title.userPreferred || manga.title.english || manga.title.native || "Untitled work";
}

function collectAniListTitles(manga: MangaDetail): string[] {
  const raw = [
    manga.title.english,
    manga.title.userPreferred,
    manga.title.romaji,
    manga.title.native,
    ...(manga.synonyms || []),
  ];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const candidate of raw) {
    const trimmed = candidate?.trim();
    if (!trimmed) continue;
    const key = trimmed.toLocaleLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
    if (result.length >= 8) break;
  }
  return result;
}

export default function MangaReadPage() {
  const [, params] = useRoute("/manga/:id/read");
  const { manga, isLoading, error, retry } = useMangaDetail(params?.id);

  const searchTitles = useMemo(() => (manga ? collectAniListTitles(manga) : []), [manga]);
  const readerQuery = trpc.mangaDex.findByAniList.useQuery(
    {
      anilistId: manga?.id || 1,
      titles: searchTitles.length ? searchTitles : ["Manga"],
      year: manga?.startDate?.year ?? null,
    },
    {
      enabled: Boolean(manga && searchTitles.length > 0),
      staleTime: 120_000,
      retry: false,
    },
  );

  if (isLoading) {
    return (
      <main className="detail-loading manga-detail-loading" aria-live="polite">
        <Link href="/manga" className="detail-back"><ArrowLeft size={17} /> Back to the reading room</Link>
        <div className="detail-loading__spine"><span>07</span><p>READ<br />HERE</p></div>
        <div className="detail-loading__copy">
          <p className="section-heading__eyebrow">Reading room</p>
          <h1>Opening the<br /><em>chapters.</em></h1>
          <p>Loading AniList record and checking MangaDex for readable English chapters.</p>
          <div className="detail-loading__status"><LoaderCircle className="detail-loading__spinner" /><span>Preparing reader</span></div>
        </div>
      </main>
    );
  }

  if (error || !manga) {
    return (
      <main className="detail-loading detail-loading--error manga-detail-loading">
        <Link href="/manga" className="detail-back"><ArrowLeft size={17} /> Back to the reading room</Link>
        <div className="detail-loading__spine"><span>07</span><p>READ<br />HERE</p></div>
        <div className="detail-loading__copy">
          <p className="section-heading__eyebrow">Archive interruption</p>
          <h1>The print<br /><em>file stayed closed.</em></h1>
          <p>{error || "That manga record could not be found."}</p>
          <button type="button" className="button button--signal" onClick={retry}>Try the signal again <ArrowUpRight size={17} /></button>
        </div>
      </main>
    );
  }

  const cover = manga.coverImage?.extraLarge || manga.coverImage?.large || null;
  const mangaDexMatch = readerQuery.data?.match || null;
  const mangaDexChapters = readerQuery.data?.chapters || [];
  const canReadOnMangaDex = Boolean(mangaDexMatch && mangaDexChapters.length > 0);
  const anilistUrl = `https://anilist.co/manga/${manga.id}`;

  return (
    <div className="anima-page manga-read-page">
      <header className="detail-header">
        <Link href="/" className="brand" aria-label="Return to Anima home"><img src={BRAND_MARK} alt="" className="brand__mark" /><span className="brand__name">ANIMA</span></Link>
        <div className="manga-read-header-links">
          <Link href={`/manga/${manga.id}`} className="detail-back"><ArrowLeft size={17} /> Print file</Link>
          <Link href="/manga" className="detail-back"><BookOpenText size={17} /> Manga index</Link>
        </div>
      </header>

      <main className="manga-read-main">
        <section className="manga-read-masthead">
          <aside className="detail-index"><span>07</span><p>READING<br />ROOM</p></aside>
          <div>
            <p className="section-heading__eyebrow"><BookOpenText size={14} /> Source: MangaDex · Metadata: AniList</p>
            <h1>{titleOf(manga)}</h1>
            <p>Select a chapter from the dropdown below. Your last-read chapter is saved locally on this device.</p>
          </div>
        </section>

        {readerQuery.isLoading ? (
          <div className="manga-reader-checking" aria-live="polite">
            <LoaderCircle className="spin-icon" size={26} />
            <div>
              <strong>Searching MangaDex for readable chapters…</strong>
              <p>Matching “{titleOf(manga)}” against available English MangaDex releases.</p>
            </div>
          </div>
        ) : canReadOnMangaDex && mangaDexMatch ? (
          <section className="manga-read-surface" aria-label="Manga chapter reader">
            <MangaDexChapterReader
              manga={mangaDexMatch}
              chapters={mangaDexChapters}
              anilistId={manga.id}
              displayTitle={titleOf(manga)}
              displayCoverUrl={cover}
            />
          </section>
        ) : (
          <section className="manga-reader-fallback" aria-label="MangaDex unavailable">
            <CircleAlert size={26} />
            <div>
              <p className="section-heading__eyebrow">Unavailable on MangaDex</p>
              <h2>
                {readerQuery.error
                  ? "MangaDex could not be reached right now."
                  : mangaDexMatch
                    ? "No readable English chapters on MangaDex."
                    : "This title is not available on MangaDex."}
              </h2>
              <p>
                {readerQuery.error
                  ? readerQuery.error.message
                  : mangaDexMatch
                    ? `MangaDex lists “${mangaDexMatch.title}”, but currently has no readable English chapters in safe/suggestive ratings.`
                    : `“${titleOf(manga)}” was returned by AniList, but no matching readable record was found on MangaDex.`}
              </p>
              <div className="manga-reader-fallback__actions">
                <a className="button button--signal" href={anilistUrl} target="_blank" rel="noreferrer">
                  Read on AniList <ArrowUpRight size={18} />
                </a>
                <Link className="button button--quiet" href={`/manga/${manga.id}`}>
                  <ArrowLeft size={16} /> Back to print file
                </Link>
                {mangaDexMatch && (
                  <a className="button button--quiet" href={`https://mangadex.org/title/${mangaDexMatch.id}`} target="_blank" rel="noreferrer">
                    Check MangaDex entry <ExternalLink size={16} />
                  </a>
                )}
              </div>
            </div>
          </section>
        )}
      </main>

      <footer className="site-footer">
        <div className="site-footer__brand"><img src={BRAND_MARK} alt="" /><span>ANIMA</span></div>
        <p>Metadata from AniList; readable chapters served live from MangaDex.</p>
        <a href={anilistUrl} target="_blank" rel="noreferrer">View on AniList <ArrowUpRight size={15} /></a>
      </footer>
    </div>
  );
}
