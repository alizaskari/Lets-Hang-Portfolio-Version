import pytest
import pandas as pd
from unittest.mock import patch
from api_movie_rec_sys import app


@pytest.fixture
def client():
    app.config['TESTING'] = True
    with app.test_client() as client:
        yield client


def make_movie_df(rows):
    """Helper: build a DataFrame matching now_playing_movies() output."""
    return pd.DataFrame(rows, columns=['release_date', 'title', 'vote_average'])


# --- /up ---

def test_health_check_status_code(client):
    assert client.get('/up').status_code == 200

def test_health_check_returns_ok(client):
    assert client.get('/up').get_json() == {'status': 'ok'}

def test_health_check_content_type(client):
    assert client.get('/up').content_type == 'application/json'

def test_health_check_rejects_post(client):
    assert client.post('/up').status_code == 405


# --- /now_playing_movie_recs ---

ONE_MOVIE_DF = make_movie_df([['2024-01-15', 'Dune: Part Two', '8.1']])

@patch('api_movie_rec_sys.now_playing_movies')
def test_recommend_status_code(mock_fn, client):
    mock_fn.return_value = ONE_MOVIE_DF
    assert client.post('/now_playing_movie_recs').status_code == 200

@patch('api_movie_rec_sys.now_playing_movies')
def test_recommend_content_type(mock_fn, client):
    mock_fn.return_value = ONE_MOVIE_DF
    assert client.post('/now_playing_movie_recs').content_type == 'application/json'

@patch('api_movie_rec_sys.now_playing_movies')
def test_recommend_returns_movie_recs_key(mock_fn, client):
    mock_fn.return_value = ONE_MOVIE_DF
    assert 'movie_recs' in client.post('/now_playing_movie_recs').get_json()

@patch('api_movie_rec_sys.now_playing_movies')
def test_recommend_correct_fields(mock_fn, client):
    mock_fn.return_value = ONE_MOVIE_DF
    data = client.post('/now_playing_movie_recs').get_json()
    assert set(data['movie_recs'][0].keys()) == {'release_date', 'title', 'vote_average'}

@patch('api_movie_rec_sys.now_playing_movies')
def test_recommend_vote_average_rounded(mock_fn, client):
    mock_fn.return_value = make_movie_df([['2024-01-15', 'Dune: Part Two', '8.12345']])
    data = client.post('/now_playing_movie_recs').get_json()
    assert data['movie_recs'][0]['vote_average'] == round(float('8.12345'), 2)

@patch('api_movie_rec_sys.now_playing_movies')
def test_recommend_multiple_movies(mock_fn, client):
    mock_fn.return_value = make_movie_df([
        ['2024-01-15', 'Dune: Part Two', '8.1'],
        ['2024-01-10', 'Oppenheimer',    '7.5'],
        ['2024-01-05', 'Wonka',          '6.8'],
    ])
    data = client.post('/now_playing_movie_recs').get_json()
    assert len(data['movie_recs']) == 3

@patch('api_movie_rec_sys.now_playing_movies')
def test_recommend_empty_dataframe(mock_fn, client):
    mock_fn.return_value = make_movie_df([])
    assert client.post('/now_playing_movie_recs').get_json() == {'movie_recs': []}

@patch('api_movie_rec_sys.now_playing_movies')
def test_recommend_correct_values(mock_fn, client):
    mock_fn.return_value = ONE_MOVIE_DF
    data = client.post('/now_playing_movie_recs').get_json()
    assert data['movie_recs'][0] == {
        'release_date': '2024-01-15',
        'title': 'Dune: Part Two',
        'vote_average': 8.1,
    }

@patch('api_movie_rec_sys.now_playing_movies')
def test_recommend_rejects_get(mock_fn, client):
    assert client.get('/now_playing_movie_recs').status_code == 405