#!/bin/bash

echo "============================================================"
echo "  Starting Aviation Reliability Intelligence Platform Backend"
echo "============================================================"

# Check if port 8000 is in use
PORT=8000
PIDS=$(lsof -ti :$PORT)

if [ -n "$PIDS" ]; then
    echo "⚠️  Port $PORT is currently in use by PID(s): $PIDS"
    echo "🔄  Killing zombie processes..."
    kill -9 $PIDS 2>/dev/null
    sleep 1
    echo "✅  Port $PORT is now free."
else
    echo "✅  Port $PORT is free."
fi

# Check for virtual environment
if [ -d "venv" ]; then
    echo "🚀  Activating virtual environment..."
    source venv/bin/activate
else
    echo "❌  Virtual environment (venv) not found. Please set it up first."
    exit 1
fi

# Run the backend from the backend/ directory so imports resolve correctly
echo "⚡  Starting Uvicorn server..."
cd backend && uvicorn main:app --host 0.0.0.0 --port $PORT --reload
