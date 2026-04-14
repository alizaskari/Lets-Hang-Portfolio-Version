# -*- coding: utf-8 -*-
"""Movie Recommendation System.ipynb

(Already done: 
## Make requirements.txt
pip freeze > requirements.txt)

Make a virtual env in rec_sys/
python -m venv venv_rec_sys

Activate venv_rec_sys before running
(reverse the slash for Windows)
    source venv_rec_sys/bin/activate 
(in Git Bash)
    source venv_rec_sys/Scripts/activate 

Install packages in requirements.txt
pip install -r requirements.txt

Run in rec_sys/
python api_movie_rec_sys.py

Run unit tests
pytest test_api_movie_rec_sys.py -v
"""

# import sys
# import os
# sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'libs'))

## add a Flask wrapper
from flask import Flask, request, jsonify
from flask_cors import CORS

app = Flask(__name__)
CORS(app, origins=["http://localhost:5173", "http://localhost:3000"])

"""## Importing Libraries"""

import pandas as pd
import numpy as np
import requests

import os # For securely loading the API key
import json

# from waitress import serve
# import falcon

# save API key in .env file
tmdb_api_key = os.environ.get("TMDB_API_KEY") 
tmdb_access_token = os.environ.get("TMDB_ACCESS_TOKEN") 
# for key, value in os.environ.items():
#     print(f'{key}: {value}')

# print(f"tmdb_api_key = {tmdb_api_key}, tmdb_access_token = {tmdb_access_token}")
# print(f"Authorization: Bearer {tmdb_access_token}")

url = "https://api.themoviedb.org/3/movie/now_playing?language=en-US&page=1"

headers = {
    "accept": "application/json", 
    # "TMDB_API_KEY": tmdb_api_key,
    "Authorization": f"Bearer {tmdb_access_token}"
}

response = requests.get(url, headers=headers)

# print(response.text)

def now_playing_movies():
    """### Load data from API"""
    # readData = response.read()
    data = (response.json())["results"]
    # print(len(data))  # 20
    keys = ["release_date", "title", "vote_average"]    # "overview"
    movies_tmdb_df = pd.DataFrame(columns=keys)
    data_to_add = []    # keep in list, and only add to df once
    for tuple in data:
        # sorted(tuple.keys())    # sort dictionary keys
        sliced_tuple = [tuple[k] for k in keys if k in tuple]
        # use list to force the order
        # sliced_tuple = [tuple["release_date"], tuple["title"], tuple["vote_average"]]
        # print(sliced_tuple)
        # print(tuple if tuple["title"] == "Project Hail Mary" else "")
        data_to_add.append(sliced_tuple)
    # df = {k: data}
    # data["title"]["overview"]["vote_average"]
    data_to_add = pd.DataFrame(data_to_add, columns=keys)
    # print(f"data_to_add = {data_to_add}")
    movies_tmdb_df = pd.concat([movies_tmdb_df, data_to_add], ignore_index=True)
    # df = pd.json_normalize(df)
    print(movies_tmdb_df)


    # Drop any row with NaN vals
    movies_tmdb_df.dropna(inplace=True) # subset=['title_year'], inplace=True

    return movies_tmdb_df

## Add a route
@app.route('/now_playing_movie_recs', methods=['POST'])
def recommend():
    in_theatre = now_playing_movies()

    movie_recs = [
        {'release_date': release_date, 'title': title, 'vote_average': round(float(vote_average), 2)}
        for release_date, title, vote_average in in_theatre.values.tolist()
        # iterate through df values
    ]
    return jsonify({'movie_recs': movie_recs})

@app.route('/up', methods=['GET'])
def health_check():
    return jsonify({'status': 'ok'})

if __name__ == '__main__':
    app.run(port=5001)
    # serve(app, host="127.0.0.1", port=8000)