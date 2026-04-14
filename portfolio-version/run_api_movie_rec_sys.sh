#!/bin/bash

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REC_SYS_DIR="$SCRIPT_DIR/rec_sys"

SCRIPTS=("$REC_SYS_DIR/api_movie_rec_sys.py")
PIDS=()
LOG_DIR="./logs"
mkdir -p "$LOG_DIR"

run_forever() {
    local script=$1
    local logfile="$LOG_DIR/$(basename "$script" .py).log"
    while true; do
        echo "[$(date)] Starting $script" | tee -a "$logfile"
        python3 -u "$script" >> "$logfile" 2>&1
        echo "[$(date)] $script crashed or exited. Restarting in 3s..." | tee -a "$logfile"
        sleep 3
    done
}

cleanup() {
    echo "Shutting down all scripts..."
    kill "${PIDS[@]}" 2>/dev/null
    exit 0
}
trap cleanup SIGINT SIGTERM

for script in "${SCRIPTS[@]}"; do
    run_forever "$script" &
    PIDS+=($!)
    echo "Started $script with PID $!"
done

echo "All scripts running. PIDs: ${PIDS[*]}"
wait