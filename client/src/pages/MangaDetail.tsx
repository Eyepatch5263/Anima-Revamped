/**
 * Midnight Editorial design reminder: Manga detail pages are print story files—slow reading, publication notes, and connected editions,
 * with a direct link to the MangaDex reading room (/manga/:id/read) or AniList fallback when unavailable.
 */
import { useMemo } from "react";
import { ArrowLeft, ArrowUpRight, Bookmark, BookOpenText, Check, CircleAlert, ExternalLink, GitBranch, LoaderCircle, PenLine, Sparkles, Users } from "lucide-react";
import { Link, useRoute } from "wouter";
import { type MangaDetail, type RelatedMangaMedia, useMangaDetail } from "@/hooks/useMangaDetail";
import { useMangaFavorites } from "@/hooks/useMangaFavorites";
import { trpc } from "@/lib/trpc";
import "./MangaDetail.css";

const BRAND_MARK = "/anima-brand-mark_e15d6eac.png";
function titleOf(manga: MangaDetail | RelatedMangaMedia) { return manga.title.userPreferred || manga.title.english || manga.title.native || "Untitled work"; }
function detailText(value?: string | null) { return value ? value.replace(/_/g, " ") : "—"; }
function stripHtml(value?: string | null) { return (value || "No official synopsis is available for this print story yet.").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]*>/g, "").replace(/\n{3,}/g, "\n\n").trim(); }
function publicationDate(value?: MangaDetail["startDate"] | MangaDetail["endDate"]) { if (!value?.year) return "—"; const date = new Date(Date.UTC(value.year, Math.max(0, (value.month || 1) - 1), value.day || 1)); return new Intl.DateTimeFormat("en", { year: "numeric", month: value.month ? "short" : undefined, day: value.day ? "numeric" : undefined }).format(date); }
function mediaHref(media: RelatedMangaMedia) { return media.type === "ANIME" ? `/anime/${media.id}` : `/manga/${media.id}`; }
function mediaLength(media: RelatedMangaMedia) { return media.chapters ? `${media.chapters} chapters` : media.volumes ? `${media.volumes} volumes` : media.episodes ? `${media.episodes} episodes` : detailText(media.status); }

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

function ConnectedMediaCard({ media, relation, index }: { media: RelatedMangaMedia; relation: string; index: number }) {
  const image = media.coverImage?.extraLarge || media.coverImage?.large;
  return <Link href={mediaHref(media)} className="relation-card manga-detail-relation" aria-label={`Open ${relation.toLowerCase()} ${titleOf(media)}`}><div className="relation-card__art">{image ? <img src={image} alt="" loading="lazy" /> : <div className="relation-card__fallback" />}<span>{String(index + 1).padStart(2, "0")}</span></div><div className="relation-card__copy"><p>{relation.replace(/_/g, " ")} · {media.type || "MANGA"}</p><h3>{titleOf(media)}</h3><span>{detailText(media.format)} · {mediaLength(media)}</span></div></Link>;
}

function SuggestedMediaCard({ media, rating, index }: { media: RelatedMangaMedia; rating?: number | null; index: number }) {
  const image = media.coverImage?.extraLarge || media.coverImage?.large;
  return <Link href={mediaHref(media)} className="recommendation-card" aria-label={`Open suggested title ${titleOf(media)}`}><div className="recommendation-card__rank">{String(index + 1).padStart(2, "0")}</div><div className="recommendation-card__art">{image ? <img src={image} alt="" loading="lazy" /> : <div className="recommendation-card__fallback" />}<span><b>{media.averageScore ?? "—"}</b><small>index</small></span></div><div className="recommendation-card__copy"><h3>{titleOf(media)}</h3><p>{media.genres?.filter(Boolean).slice(0, 2).join(" · ") || (rating ? `${rating} reader signals` : "Suggested by AniList")}</p></div></Link>;
}

function LoadingMangaDetail() { return <main className="detail-loading manga-detail-loading" aria-live="polite"><Link href="/manga" className="detail-back"><ArrowLeft size={17} /> Back to the reading room</Link><div className="detail-loading__spine"><span>05</span><p>PRINT<br />FILE</p></div><div className="detail-loading__artifact" aria-hidden="true"><div className="detail-loading__poster detail-loading__poster--rear" /><div className="detail-loading__poster detail-loading__poster--front"><img src={BRAND_MARK} alt="" /></div><i /></div><div className="detail-loading__copy"><p className="section-heading__eyebrow">Reading-room signal</p><h1>Opening the<br /><em>print file.</em></h1><p>Collecting the people, publication notes, and connected editions around this work.</p><div className="detail-loading__status"><LoaderCircle className="detail-loading__spinner" /><span>AniList record in transit</span></div></div></main>; }
function ErrorMangaDetail({ message, retry }: { message: string; retry: () => void }) { return <main className="detail-loading detail-loading--error manga-detail-loading"><Link href="/manga" className="detail-back"><ArrowLeft size={17} /> Back to the reading room</Link><div className="detail-loading__spine"><span>05</span><p>PRINT<br />FILE</p></div><div className="detail-loading__artifact detail-loading__artifact--closed" aria-hidden="true"><div className="detail-loading__poster detail-loading__poster--rear" /><div className="detail-loading__poster detail-loading__poster--front"><CircleAlert className="detail-loading__alert" /></div><i /></div><div className="detail-loading__copy"><p className="section-heading__eyebrow">Archive interruption</p><h1>The print<br /><em>file stayed closed.</em></h1><p>{message}</p><button type="button" className="button button--signal" onClick={retry}>Try the signal again <ArrowUpRight size={17} /></button></div></main>; }

export default function MangaDetailPage() {
  const [, params] = useRoute("/manga/:id");
  const { manga, isLoading, error, retry } = useMangaDetail(params?.id);
  const { count: favoriteCount, isSaved, toggle } = useMangaFavorites();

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

  if (isLoading) return <LoadingMangaDetail />;
  if (error || !manga) return <ErrorMangaDetail message={error || "That manga record could not be found."} retry={retry} />;

  const cover = manga.coverImage?.extraLarge || manga.coverImage?.large;
  const isFavorite = isSaved(manga.id);
  const characters = manga.characters?.edges?.filter((edge) => edge?.node) || [];
  const staff = manga.staff?.edges?.filter((edge) => edge?.node) || [];
  const related = (manga.relations?.edges || []).flatMap((edge) => edge?.node ? [{ media: edge.node, relation: edge.relationType || "RELATED" }] : []).filter((entry, index, items) => items.findIndex((candidate) => candidate.media.id === entry.media.id) === index).slice(0, 6);
  const relatedIds = new Set(related.map((entry) => entry.media.id));
  const recommendations = (manga.recommendations?.nodes || []).flatMap((entry) => entry?.mediaRecommendation && entry.mediaRecommendation.id !== manga.id && !relatedIds.has(entry.mediaRecommendation.id) ? [{ media: entry.mediaRecommendation, rating: entry.rating }] : []).filter((entry, index, items) => items.findIndex((candidate) => candidate.media.id === entry.media.id) === index).slice(0, 6);
  const synopsis = stripHtml(manga.description).split(/\n\s*\n/);
  const toggleFavorite = () => toggle({ id: manga.id, title: titleOf(manga), coverImage: cover || null, averageScore: manga.averageScore || null, format: manga.format || null, chapters: manga.chapters || null, volumes: manga.volumes || null, genres: manga.genres?.filter((genre): genre is string => Boolean(genre)) || [] });

  const mangaDexChapters = readerQuery.data?.chapters || [];
  const canReadOnMangaDex = Boolean(readerQuery.data?.match && mangaDexChapters.length > 0);
  const anilistUrl = `https://anilist.co/manga/${manga.id}`;

  return (
    <div className="anima-page detail-page manga-detail-page">
      <header className="detail-header">
        <Link href="/" className="brand" aria-label="Return to Anima home"><img src={BRAND_MARK} alt="" className="brand__mark" /><span className="brand__name">ANIMA</span></Link>
        <div className="manga-detail-header-actions">
          <Link href="/manga/favorites" className="detail-back" aria-label="Open your favorite Manga"><Bookmark size={17} /> {favoriteCount ? `${favoriteCount} saved` : "Your shelf"}</Link>
          <Link href="/manga" className="detail-back"><ArrowLeft size={17} /> The reading room</Link>
        </div>
      </header>
      <main>
        <section className="detail-hero">
          <div className="detail-hero__backdrop" aria-hidden="true">{manga.bannerImage ? <img src={manga.bannerImage} alt="" /> : cover ? <img src={cover} alt="" /> : null}<div className="detail-hero__veil" /></div>
          <div className="detail-hero__meta-line"><span>05 / Print file</span><span>{detailText(manga.format)} · {publicationDate(manga.startDate)}</span></div>
          <div className="detail-hero__layout">
            <div className="detail-hero__poster manga-detail-poster">{cover ? <img src={cover} alt={`Cover art for ${titleOf(manga)}`} /> : <div className="detail-hero__poster-fallback" />}</div>
            <div className="detail-hero__copy">
              <p className="detail-hero__native">{manga.title.native}</p>
              <h1>{titleOf(manga)}</h1>
              <div className="detail-hero__facts">
                <span><b>{manga.averageScore ?? "—"}</b><small>index</small></span>
                <span>{detailText(manga.format)}</span>
                <span>{manga.chapters ? `${manga.chapters} chapters` : manga.volumes ? `${manga.volumes} volumes` : detailText(manga.status)}</span>
                {manga.countryOfOrigin && <span>{manga.countryOfOrigin}</span>}
              </div>
              <div className="detail-hero__genres">{manga.genres?.filter(Boolean).map((genre) => <span key={genre}>{genre}</span>)}</div>
              <div className="detail-hero__actions">
                <button type="button" className={`button manga-favorite-toggle ${isFavorite ? "manga-favorite-toggle--saved" : ""}`} onClick={toggleFavorite} aria-pressed={isFavorite}>
                  {isFavorite ? <><Check size={18} /> Saved to favorites</> : <><Bookmark size={18} /> Save to favorites</>}
                </button>
                {readerQuery.isLoading ? (
                  <Link href={`/manga/${manga.id}/read`} className="button button--signal">
                    <LoaderCircle className="spin-icon" size={18} /> Checking reader…
                  </Link>
                ) : canReadOnMangaDex ? (
                  <Link href={`/manga/${manga.id}/read`} className="button button--signal">
                    <BookOpenText size={18} /> Read manga ({mangaDexChapters.length} ch.)
                  </Link>
                ) : (
                  <a className="button button--signal" href={anilistUrl} target="_blank" rel="noreferrer">
                    Read on AniList <ArrowUpRight size={18} />
                  </a>
                )}
              </div>
            </div>
          </div>
        </section>

        <section className="detail-story" aria-labelledby="manga-story-title">
          <aside className="detail-index"><span>06</span><p>THE<br />WORK</p></aside>
          <div className="detail-story__copy">
            <p className="section-heading__eyebrow">The premise</p>
            <h2 id="manga-story-title">The whole<br /><em>volume.</em></h2>
            <div className="detail-story__prose">{synopsis.map((paragraph, index) => <p key={index}>{paragraph}</p>)}</div>
          </div>
          <div className="detail-story__notes">
            <dl>
              <div><dt>Status</dt><dd>{detailText(manga.status)}</dd></div>
              <div><dt>Source</dt><dd>{detailText(manga.source)}</dd></div>
              <div><dt>First published</dt><dd>{publicationDate(manga.startDate)}</dd></div>
              <div><dt>Completed</dt><dd>{publicationDate(manga.endDate)}</dd></div>
              <div><dt>Readers</dt><dd>{manga.popularity ? new Intl.NumberFormat("en", { notation: "compact" }).format(manga.popularity) : "—"}</dd></div>
            </dl>
          </div>
        </section>

        <section className="manga-publication" aria-labelledby="publication-title">
          <div><p className="section-heading__eyebrow"><BookOpenText size={14} /> Publication record</p><h2 id="publication-title">The edition<br /><em>in hand.</em></h2></div>
          <dl>
            <div><dt>Volumes</dt><dd>{manga.volumes ?? "—"}</dd></div>
            <div><dt>Chapters</dt><dd>{manga.chapters ?? "—"}</dd></div>
            <div><dt>Favourites</dt><dd>{manga.favourites ? new Intl.NumberFormat("en", { notation: "compact" }).format(manga.favourites) : "—"}</dd></div>
            <div><dt>Origin</dt><dd>{manga.countryOfOrigin || "—"}</dd></div>
          </dl>
        </section>

        {related.length > 0 && <section className="detail-relations" aria-labelledby="manga-relations-title"><aside className="detail-index"><span>07</span><p>THE<br />THREAD</p></aside><div className="detail-relations__body"><div className="detail-relations__heading"><div><p className="section-heading__eyebrow"><GitBranch size={14} /> In the same shelf</p><h2 id="manga-relations-title">Follow the<br /><em>editions.</em></h2></div><p>Adaptations, prequels, sequels, and companion works connected in the AniList record.</p></div><div className="relation-rail">{related.map((entry, index) => <ConnectedMediaCard key={entry.media.id} media={entry.media} relation={entry.relation} index={index} />)}</div></div></section>}
        <section className="detail-people manga-detail-people" aria-labelledby="manga-characters-title"><div className="detail-people__heading"><div><p className="section-heading__eyebrow">The cast on paper</p><h2 id="manga-characters-title">Meet the<br /><em>characters.</em></h2></div><p>Character details are supplied live by the current AniList record.</p></div>{characters.length ? <div className="character-rail">{characters.map((edge) => { const character = edge?.node; if (!character) return null; return <article key={character.id} className="character-card"><div className="character-card__image">{character.image?.large ? <img src={character.image.large} alt="" loading="lazy" /> : <Users size={28} />}</div><p className="character-card__role">{detailText(edge?.role)}</p><h3>{character.name?.full || character.name?.native || "Unknown character"}</h3><p className="character-card__actor">{character.name?.native || "Character file available"}</p></article>; })}</div> : <p className="manga-detail-empty">AniList has not listed character detail for this edition.</p>}</section>
        {staff.length > 0 && <section className="manga-credits" aria-labelledby="manga-credits-title"><div><p className="section-heading__eyebrow"><PenLine size={14} /> Byline and craft</p><h2 id="manga-credits-title">The hands<br /><em>behind it.</em></h2><p>Selected creator credits, supplied live by AniList.</p></div><div className="manga-credits__list">{staff.map((edge, index) => { const person = edge?.node; if (!person) return null; const content = <><span>{String(index + 1).padStart(2, "0")}</span><div>{person.image?.large ? <img src={person.image.large} alt="" loading="lazy" /> : <PenLine size={18} />}</div><strong>{person.name?.full || person.name?.native || "Unknown creator"}</strong><small>{edge?.role || "Creator"}</small>{person.siteUrl && <ExternalLink size={16} />}</>; return person.siteUrl ? <a key={person.id} href={person.siteUrl} target="_blank" rel="noreferrer">{content}</a> : <div key={person.id}>{content}</div>; })}</div></section>}
        {recommendations.length > 0 && <section className="detail-recommendations" aria-labelledby="manga-recommendations-title"><div className="detail-recommendations__intro"><p className="section-heading__eyebrow"><Sparkles size={14} /> Beyond this volume</p><h2 id="manga-recommendations-title">Turn to<br /><em>these next.</em></h2><p>Suggested through the community pathways around this work, supplied live by AniList.</p></div><div className="recommendation-grid">{recommendations.map((entry, index) => <SuggestedMediaCard key={entry.media.id} media={entry.media} rating={entry.rating} index={index} />)}</div></section>}
      </main>
      <footer className="site-footer"><div className="site-footer__brand"><img src={BRAND_MARK} alt="" /><span>ANIMA</span></div><p>Metadata from AniList; readable chapters served live from MangaDex.</p><a href={anilistUrl} target="_blank" rel="noreferrer">View on AniList <ArrowUpRight size={15} /></a></footer>
    </div>
  );
}
