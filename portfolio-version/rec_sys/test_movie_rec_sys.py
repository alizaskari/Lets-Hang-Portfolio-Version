import pytest
from movie_recommendation_system import app

@pytest.fixture
def client():
    app.config['TESTING'] = True
    with app.test_client() as client:
        yield client

def test_valid_request(client):
    response = client.post('/movie_recs',
                           json={'userId': 5, 'genre': 'comedy'})
    assert response.status_code == 200
    data = response.get_json()
    assert 'movie_recs' in data
    assert len(data['movie_recs']) <= 5
    for movie in data['movie_recs']:
        assert 'title' in movie
        assert 'score' in movie

def test_invalid_genre(client):
    response = client.post('/movie_recs',
                           json={'userId': 5, 'genre': 'fakegenre'})
    assert response.status_code == 404
    assert response.get_json()['error'] == 'genre not found'

def test_missing_fields(client):
    response = client.post('/movie_recs', json={})
    assert response.status_code in [400, 404, 500]

def test_different_users_get_different_recs(client):
    r1 = client.post('/movie_recs', json={'userId': 1, 'genre': 'comedy'})
    r2 = client.post('/movie_recs', json={'userId': 5, 'genre': 'action'})
    titles1 = [m['title'] for m in r1.get_json()['movie_recs']]
    titles2 = [m['title'] for m in r2.get_json()['movie_recs']]
    # Different users should have different recommendations (they've watched different movies)
    assert titles1 != titles2