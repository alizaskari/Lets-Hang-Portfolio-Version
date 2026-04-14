#!/bin/bash

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REC_SYS_DIR="$SCRIPT_DIR/rec_sys"

# activate venv venv_rec_sys
VENV_DIR="$REC_SYS_DIR/venv_rec_sys"

# Check for the activation script in both possible locations
if [ -f "$VENV_DIR/bin/activate" ]; then
    source "$VENV_DIR/bin/activate"
	# echo "$VENV_DIR/bin/activate"
    echo "Activated venv from bin/"
elif [ -f "$VENV_DIR/Scripts/activate" ]; then
    source "$VENV_DIR/Scripts/activate"
	# echo "$VENV_DIR/Scripts/activate"
    echo "Activated venv from Scripts/"
else
    echo "Error: Could not find virtual environment in '$VENV_DIR'"
    return 1 2>/dev/null || exit 1
fi

SCRIPTS=("$REC_SYS_DIR/movie_recommendation_system.py")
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