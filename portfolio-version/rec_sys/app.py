# -*- coding: utf-8 -*-
"""
app.py — Flask entry point for Dokku deployment

Routes:
    GET  /up                      health check
    GET  /genres                  list supported genres
    POST /movie_recs              genre-based recommendations (TMDB + TF-IDF)
    POST /now_playing_movie_recs  currently playing movies from TMDB

Env vars required:
    TMDB_ACCESS_TOKEN

Run locally:
    python app.py

Run with gunicorn (production / Dokku):
    gunicorn app:app --workers 1 --timeout 120
"""

import os
import requests
import pandas as pd
from flask import Flask, jsonify, request
from flask_cors import CORS

from movie_recommendation_system import (
    generate_recommendations,
    get_available_genres,
)

app = Flask(__name__)
CORS(app, origins=["http://localhost:5173", "http://localhost:3000"])

# ---------------------------------------------------------------------------
# TMDB setup
# ---------------------------------------------------------------------------

TMDB_ACCESS_TOKEN = os.environ.get("TMDB_ACCESS_TOKEN")

TMDB_HEADERS = {
    "accept": "application/json",
    "Authorization": f"Bearer {TMDB_ACCESS_TOKEN}",
}

# ---------------------------------------------------------------------------
# TMDB helpers
# ---------------------------------------------------------------------------

def now_playing_movies() -> pd.DataFrame:
    """Fetch currently playing movies from TMDB."""
    url = "https://api.themoviedb.org/3/movie/now_playing?language=en-US&page=1"
    resp = requests.get(url, headers=TMDB_HEADERS, timeout=10)
    resp.raise_for_status()
    data = resp.json().get("results", [])

    keys = ["release_date", "title", "vote_average"]
    rows = [[item.get(k) for k in keys] for item in data]
    df = pd.DataFrame(rows, columns=keys)
    df.dropna(inplace=True)
    return df


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------

@app.route("/up", methods=["GET"])
def health_check():
    return jsonify({"status": "ok"})


@app.route("/genres", methods=["GET"])
def genres():
    """Return the list of genres the recommendation system supports."""
    return jsonify({"genres": get_available_genres()})


@app.route("/movie_recs", methods=["POST"])
def movie_recs():
    """
    Body: { "genre": "comedy" }
    Returns top 5 recommendations ranked by TF-IDF similarity + vote average.
    """
    body = request.get_json(silent=True) or {}
    genre = body.get("genre", "").strip()

    if not genre:
        return jsonify({"error": "genre is required"}), 400

    recs = generate_recommendations(genre, top_n=5)

    if not recs:
        return jsonify({
            "error": f"No recommendations found for genre '{genre}'. "
                     "Check /genres for supported values."
        }), 404

    return jsonify({"movie_recs": recs})


@app.route("/now_playing_movie_recs", methods=["POST"])
def now_playing_movie_recs():
    """Return movies currently playing in theatres from TMDB."""
    try:
        df = now_playing_movies()
    except requests.RequestException as e:
        return jsonify({"error": f"TMDB request failed: {str(e)}"}), 502

    movie_recs = [
        {
            "release_date": release_date,
            "title": title,
            "vote_average": round(float(vote_average), 2),
        }
        for release_date, title, vote_average in df.values.tolist()
    ]
    return jsonify({"movie_recs": movie_recs})


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5001))
    app.run(host="0.0.0.0", port=port)