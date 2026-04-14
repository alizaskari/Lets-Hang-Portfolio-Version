#!/bin/bash
# Get the directory where this script is located
# in lets-hang/rec_sys/
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# activate venv venv_rec_sys
VENV_DIR="$SCRIPT_DIR/venv_rec_sys"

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

# configuration: define file path
MAIN_DIR="$SCRIPT_DIR"
REC_SYS_DIR="$MAIN_DIR/rec_sys"
LOG_DIR="./logs"
mkdir -p "$LOG_DIR"

PIDS=()

run_forever() {
    local script=$1
    local logfile="$LOG_DIR/$(basename "$script" .py).log"
    while true; do
        echo "[$(date)] Starting $script" | tee -a "$logfile"
        python3 -u "$script" 2>&1 | tee -a "$logfile"
        echo "[$(date)] $script exited. Restarting in 3s..." | tee -a "$logfile"
        sleep 3
    done
}

cleanup() {
    echo ""
    echo "Shutting down all processes..."
    kill "${PIDS[@]}" 2>/dev/null
    exit 0
}
trap cleanup SIGINT SIGTERM

echo "Starting server..."
run_forever server.py &
PIDS+=($!)

# Give server a moment to bind before client starts
sleep 2

echo "Starting client..."
run_forever client.py &
PIDS+=($!)

echo ""
echo "Both running. PIDs: ${PIDS[*]}"
echo "Logs in: $LOG_DIR/"
echo "Press Ctrl+C to stop."
echo ""

wait