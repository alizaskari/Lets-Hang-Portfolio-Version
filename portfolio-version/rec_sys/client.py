import requests
import time
import json

BASE_URL = "http://127.0.0.1:5001"

def check_health():
    try:
        resp = requests.get(f"{BASE_URL}/up", timeout=3)
        data = resp.json()
        print(f"[Health] Status: {data.get('status')} (HTTP {resp.status_code})")
        return True
    except requests.exceptions.ConnectionError:
        print("[Health] Server not reachable yet...")
        return False

def get_movie_recs():
    try:
        resp = requests.post(f"{BASE_URL}/now_playing_movie_recs", timeout=5)
        data = resp.json()
        recs = data.get("movie_recs", [])
        print(f"\n[Movies] Got {len(recs)} recommendations:")
        for movie in recs:
            print(f"  {movie['title']:<30} | Rating: {movie['vote_average']} | Date: {movie['release_date']}")
    except requests.exceptions.ConnectionError:
        print("[Movies] Server not reachable.")
    except Exception as e:
        print(f"[Movies] Error: {e}")

def run_client():
    print("Client starting... waiting for server to come up.")
    # Wait for server to be ready
    for _ in range(10):
        if check_health():
            break
        time.sleep(1)
    else:
        print("Server never came up. Exiting.")
        return

    # Poll every 5 seconds
    while True:
        print("\n" + "="*55)
        check_health()
        get_movie_recs()
        print(f"[Client] Sleeping 5s...\n")
        time.sleep(5)

if __name__ == '__main__':
    run_client()