#!/bin/bash
set -e

echo "============================================"
echo "   Phone Bug Voice Clone - Environment Setup"
echo "============================================"
echo ""

PLUGIN_DIR="$(cd "$(dirname "$0")" && pwd)/com.local.indextts2.voiceclone"
RESOLVE_DIR="/Library/Application Support/Blackmagic Design/DaVinci Resolve/Workflow Integration Plugins/com.local.indextts2.voiceclone"
NODE_SOURCE="/Library/Application Support/Blackmagic Design/DaVinci Resolve/Developer/Workflow Integrations/Examples/SamplePlugin/WorkflowIntegration.node"

echo "Plugin directory: $PLUGIN_DIR"
echo "Resolve directory: $RESOLVE_DIR"
echo ""

echo "[1/5] Checking prerequisites..."
if [ ! -d "$PLUGIN_DIR" ]; then
    echo "ERROR: Plugin folder not found: $PLUGIN_DIR"
    echo "Please ensure you extracted the ZIP correctly."
    read -p "Press Enter to exit..."
    exit 1
fi

if [ ! -f "$NODE_SOURCE" ]; then
    echo "ERROR: WorkflowIntegration.node not found."
    echo "Please install DaVinci Resolve Studio with Developer SDK."
    echo "Expected: $NODE_SOURCE"
    read -p "Press Enter to exit..."
    exit 1
fi
echo "   OK."
echo ""

echo "[2/5] Installing Node.js dependencies..."
cd "$PLUGIN_DIR"
npm install
if [ $? -ne 0 ]; then
    echo "ERROR: npm install failed."
    read -p "Press Enter to exit..."
    exit 1
fi
echo "   Done."
echo ""

echo "[3/5] Installing Python dependencies..."
pip3 install -r "$PLUGIN_DIR/backend/requirements.txt"
if [ $? -ne 0 ]; then
    echo "ERROR: pip install failed."
    read -p "Press Enter to exit..."
    exit 1
fi
echo "   Done."
echo ""

echo "[4/5] Copying WorkflowIntegration.node..."
cp "$NODE_SOURCE" "$PLUGIN_DIR/electron/WorkflowIntegration.node" 2>/dev/null || echo "   WARNING: Failed to copy to extracted directory."
if [ -d "$RESOLVE_DIR/electron" ]; then
    cp "$NODE_SOURCE" "$RESOLVE_DIR/electron/WorkflowIntegration.node" 2>/dev/null && echo "   Copied to Resolve directory." || echo "   WARNING: Failed to copy to Resolve directory. Is Resolve running?"
fi
echo "   Done."
echo ""

echo "[5/5] Verifying..."
if [ -f "$RESOLVE_DIR/electron/WorkflowIntegration.node" ]; then
    echo "   OK: WorkflowIntegration.node found in Resolve directory."
elif [ -f "$PLUGIN_DIR/electron/WorkflowIntegration.node" ]; then
    echo "   OK: WorkflowIntegration.node found in extracted directory."
    echo "   Make sure to copy the entire folder to Resolve."
else
    echo "   WARNING: WorkflowIntegration.node not found in either location."
fi
echo ""

echo "============================================"
echo "   Environment setup complete!"
echo "============================================"
echo ""
if [ ! -f "$RESOLVE_DIR/app-config.json" ]; then
    echo "Next step: Copy the \"com.local.indextts2.voiceclone\" folder to:"
    echo "   /Library/Application Support/Blackmagic Design/DaVinci Resolve/Workflow Integration Plugins/"
    echo ""
fi
echo "Then restart DaVinci Resolve and open:"
echo "   Workspace > Workflow Integrations > Phone Bug Voice Clone"
echo ""
read -p "Press Enter to exit..."
