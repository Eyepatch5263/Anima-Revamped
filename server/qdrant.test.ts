import { describe, expect, it } from "vitest";
import { applyMmrRanking, combinePointVector, extractAnimeMetadata, projectVectorsTo2D } from "./qdrant";

describe("Qdrant discovery helpers", () => {
    it("extracts anime metadata across common payload schemas", () => {
        const meta = extractAnimeMetadata(1535, {
            title_english: "Death Note",
            title_romaji: "DEATH NOTE",
            genres: ["Mystery", "Psychological", "Thriller"],
            mean_score: 86,
            seasonYear: 2006,
            format: "TV",
            episodes: 37,
            studios: ["Madhouse"],
            synopsis: "<p>A high school student discovers a supernatural notebook.</p>",
            cover_image: "https://example.com/dn.jpg",
        });

        expect(meta.id).toBe(1535);
        expect(meta.anilistId).toBe(1535);
        expect(meta.title).toBe("Death Note");
        expect(meta.subtitle).toBe("DEATH NOTE");
        expect(meta.score).toBe(8.6);
        expect(meta.year).toBe(2006);
        expect(meta.studio).toBe("Madhouse");
        expect(meta.synopsis).toBe("A high school student discovers a supernatural notebook.");
        expect(meta.coverUrl).toBe("https://example.com/dn.jpg");
    });

    it("combines named multivectors deterministically", () => {
        const combined = combinePointVector({
            synopsis: [3, 4],
            title: [0, 5],
        });
        expect(combined.names).toEqual(["synopsis", "title"]);
        expect(combined.vector).toHaveLength(4);
        expect(combined.vector[0]).toBeCloseTo(0.6, 5);
        expect(combined.vector[1]).toBeCloseTo(0.8, 5);
        expect(combined.vector[2]).toBeCloseTo(0, 5);
        expect(combined.vector[3]).toBeCloseTo(1, 5);
    });

    it("projects high-dimensional vectors to bounded 2D coordinates", () => {
        const coords = projectVectorsTo2D([
            [1, 0, 0, 0],
            [0.9, 0.1, 0, 0],
            [-1, 0, 0, 0],
            [0, 1, 0, 0],
            [0, -1, 0, 0],
        ]);
        expect(coords).toHaveLength(5);
        for (const pt of coords) {
            expect(pt.x).toBeGreaterThanOrEqual(-1.05);
            expect(pt.x).toBeLessThanOrEqual(1.05);
            expect(pt.y).toBeGreaterThanOrEqual(-1.05);
            expect(pt.y).toBeLessThanOrEqual(1.05);
        }
    });

    it("diversifies near-duplicate vectors with MMR ranking", () => {
        const ranked = applyMmrRanking(
            [
                { id: "a1", relevance: 0.95, vector: [1, 0, 0] },
                { id: "a2", relevance: 0.94, vector: [0.99, 0.05, 0] },
                { id: "b1", relevance: 0.88, vector: [0, 1, 0] },
            ],
            2,
            0.7,
        );
        expect(ranked.map((item) => item.id)).toEqual(["a1", "b1"]);
    });

    it("flags adult and hentai records while keeping regular anime safe", () => {
        expect(extractAnimeMetadata(1, { title: "Safe Show", genres: ["Action", "Shounen"] }).isAdult).toBe(false);
        expect(extractAnimeMetadata(2, { title: "Adult Flag", isAdult: true }).isAdult).toBe(true);
        expect(extractAnimeMetadata(3, { title: "Hentai Genre", genres: ["Hentai"] }).isAdult).toBe(true);
        expect(extractAnimeMetadata(4, { title: "Rx Rated", rating: "Rx - Hentai" }).isAdult).toBe(true);
    });
});
