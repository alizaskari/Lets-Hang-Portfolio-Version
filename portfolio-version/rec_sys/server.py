from flask import Flask, jsonify
import pandas as pd
import random
from datetime import datetime, timedelta

app = Flask(__name__)

def now_playing_movies():
    """Mock function simulating movies currently in theatres."""
    movies = [
        ("2025-03-01", "Dune: Part Three", 8.4),
        ("2025-03-15", "The Dark Knight Returns", 8.1),
        ("2025-02-28", "Interstellar 2", 7.9),
        ("2025-03-20", "Avatar 3", 7.5),
        ("2025-03-10", "Mission Impossible 9", 7.8),
        ("2025-02-14", "John Wick 5", 7.2),
        ("2025-03-05", "Fast X: Part 2", 6.8),
    ]
    df = pd.DataFrame(movies, columns=["release_date", "title", "vote_average"])
    return df

@app.route('/now_playing_movie_recs', methods=['POST'])
def recommend():
    in_theatre = now_playing_movies()

    movie_recs = [
        {'release_date': release_date, 'title': title, 'vote_average': round(float(vote_average), 2)}
        for release_date, title, vote_average in in_theatre.values.tolist()
    ]
    return jsonify({'movie_recs': movie_recs})

@app.route('/up', methods=['GET'])
def health_check():
    return jsonify({'status': 'ok'})

if __name__ == '__main__':
    print("Starting Flask server on port 5001...")
    app.run(port=5001, debug=False)