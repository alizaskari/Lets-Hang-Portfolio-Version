# -*- coding: utf-8 -*-
"""Movie Recommendation System.ipynb

(Already done: 
## Make requirements.txt
pip freeze > requirements.txt)

Make a virtual env in rec_sys/
python -m venv venv_rec_sys

Activate venv_rec_sys before running
source venv_rec_sys/bin/activate (reverse the slash for Windows)
source venv_rec_sys/Scripts/activate (in Git Bash)

Install packages in requirements.txt
pip install -r requirements.txt

Run in rec_sys/
python movie_recommendation_system.py

Run unit tests
pytest test_movie_rec_sys.py -v


Fetches movie data from the TMDB API (discover endpoint) by genre,
then ranks results using TF-IDF cosine similarity on genre strings.

All data comes from TMDB at request time.

Requires env vars:
    TMDB_ACCESS_TOKEN

Run unit tests:
    pytest test_movie_rec_sys.py -v
"""

import os
import requests
import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import linear_kernel

TMDB_ACCESS_TOKEN = os.environ.get("TMDB_ACCESS_TOKEN")

TMDB_HEADERS = {
    "accept": "application/json",
    "Authorization": f"Bearer {TMDB_ACCESS_TOKEN}",
}

# TMDB genre name → genre ID mapping
# https://api.themoviedb.org/3/genre/movie/list
GENRE_MAP = {
    "action": 28,
    "adventure": 12,
    "animation": 16,
    "comedy": 35,
    "crime": 80,
    "documentary": 99,
    "drama": 18,
    "family": 10751,
    "fantasy": 14,
    "history": 36,
    "horror": 27,
    "music": 10402,
    "mystery": 9648,
    "romance": 10749,
    "science fiction": 878,
    "scifi": 878,
    "sci-fi": 878,
    "thriller": 53,
    "war": 10752,
    "western": 37,
}


def get_genre_id(genre: str) -> int | None:
    """Return TMDB genre ID for a genre name, or None if not found."""
    return GENRE_MAP.get(genre.lower().strip())


def fetch_movies_by_genre(genre_id: int, pages: int = 3) -> pd.DataFrame:
    """
    Fetch movies from TMDB discover endpoint for a given genre ID.
    Pulls `pages` pages (20 results each) to give the similarity
    model enough to work with.
    Returns a DataFrame with columns: tmdb_id, title, year, genres, vote_average.
    """
    rows = []
    for page in range(1, pages + 1):
        url = (
            "https://api.themoviedb.org/3/discover/movie"
            f"?with_genres={genre_id}"
            f"&sort_by=vote_average.desc"
            f"&vote_count.gte=100"   # filter out low-sample outliers
            f"&language=en-US"
            f"&page={page}"
        )
        resp = requests.get(url, headers=TMDB_HEADERS, timeout=10)
        resp.raise_for_status()
        for item in resp.json().get("results", []):
            rows.append({
                "tmdb_id":      item.get("id"),
                "title":        item.get("title", ""),
                "year":         _parse_year(item.get("release_date", "")),
                "genre_ids":    item.get("genre_ids", []),
                "vote_average": item.get("vote_average", 0.0),
            })

    if not rows:
        return pd.DataFrame(columns=["tmdb_id", "title", "year", "genres", "vote_average"])

    df = pd.DataFrame(rows)
    df.drop_duplicates(subset="tmdb_id", inplace=True)
    df.dropna(subset=["title"], inplace=True)

    # Convert genre_ids list → space-separated genre name string for TF-IDF
    id_to_name = {v: k.replace(" ", "") for k, v in GENRE_MAP.items()}
    df["genres"] = df["genre_ids"].apply(
        lambda ids: " ".join(id_to_name.get(i, str(i)) for i in ids)
    )
    df.drop(columns="genre_ids", inplace=True)

    return df.reset_index(drop=True)


def _parse_year(release_date: str) -> int | None:
    """Extract year from a TMDB release_date string like '2023-07-14'."""
    try:
        return int(release_date[:4])
    except (ValueError, TypeError):
        return None


def build_similarity_matrix(df: pd.DataFrame) -> np.ndarray:
    """Build a cosine similarity matrix from the genres column."""
    tfidf = TfidfVectorizer(stop_words="english")
    tfidf_matrix = tfidf.fit_transform(df["genres"].fillna(""))
    return linear_kernel(tfidf_matrix, tfidf_matrix)


def generate_recommendations(genre: str, top_n: int = 5) -> list[dict]:
    """
    Full pipeline:
      1. Resolve genre name → TMDB genre ID
      2. Fetch movies from TMDB
      3. Build TF-IDF similarity matrix
      4. Average similarity scores for movies matching the genre
      5. Return top_n results sorted by similarity * vote_average

    Returns a list of dicts: {title, year, vote_average, score}
    """
    genre_id = get_genre_id(genre)
    if genre_id is None:
        return []

    df = fetch_movies_by_genre(genre_id)
    if df.empty:
        return []

    sim_matrix = build_similarity_matrix(df)

    # Find rows that contain the requested genre
    genre_key = genre.lower().strip().replace(" ", "").replace("-", "")
    genre_mask = df["genres"].str.contains(genre_key, case=False, na=False)
    genre_positions = genre_mask[genre_mask].index.tolist()

    if not genre_positions:
        genre_positions = list(range(len(df)))  # fallback: use all rows

    avg_scores = sim_matrix[genre_positions, :].mean(axis=0)

    # Blend similarity score with vote_average for better ranking
    df["sim_score"] = avg_scores
    df["blended"] = df["sim_score"] * 0.5 + (df["vote_average"] / 10) * 0.5

    top = df.nlargest(top_n, "blended")

    return [
        {
            "title":        row["title"],
            "year":         int(row["year"]) if pd.notna(row["year"]) else None,
            "vote_average": round(float(row["vote_average"]), 2),
            "score":        round(float(row["blended"]), 2),
        }
        for _, row in top.iterrows()
    ]


def get_available_genres() -> list[str]:
    """Return the list of genre names the system understands."""
    seen = set()
    result = []
    for name in GENRE_MAP:
        canonical = name.replace("-", " ").replace("scifi", "science fiction")
        if canonical not in seen:
            seen.add(canonical)
            result.append(canonical)
    return sorted(result)