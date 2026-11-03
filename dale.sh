#!/bin/bash
# =============================================================================
# deploy.sh - Build the Flatbush Brewery site and upload it to SiteGround
#
# What it does:
#   1. Regenerates all HTML pages with generate-breweries.js
#   2. Shows a dry run of the upload (nothing is changed yet)
#   3. Asks for confirmation, then uploads with rsync
#
# Requirements:
#   - SSH alias "siteground" configured in ~/.ssh/config
#   - .rsync-exclude file in the project root
#   - Node.js and the marked package installed (npm install marked@12)
#
# Usage:
#   ./dale.sh
# =============================================================================

# Stop the script immediately if any command fails
set -e

# Move into the folder where this script lives, so relative paths always work
# (for example, templates/ and posts/ are found no matter where you run it from)
cd "$(dirname "$0")"

# -----------------------------------------------------------------------------
# Settings (change these only if your server details change)
# -----------------------------------------------------------------------------
REMOTE_HOST="siteground"          # SSH alias defined in ~/.ssh/config
REMOTE_DIR="www/flatbushbrewery.com/public_html/"         # Website root on the server (trailing slash matters)
EXCLUDE_FILE=".rsync-exclude"     # Files and folders never uploaded

# -----------------------------------------------------------------------------
# Step 1: Regenerate the site so the HTML matches your latest templates and posts
# -----------------------------------------------------------------------------
echo "🍺 Generating site..."
node generate-breweries.js

# -----------------------------------------------------------------------------
# Step 2: Check that the Google Analytics placeholder was fully replaced.
# If the placeholder is still in a generated page, stop before deploying.
# (templates/header.html is excluded from upload, so it is ignored here.)
# -----------------------------------------------------------------------------
echo "🔍 Checking for leftover placeholders..."
if grep -rl "{{GA_ID}}\|G-XXXXXXXXXX" . --include=*.html --exclude-dir=templates --exclude-dir=node_modules | grep -q .; then
    echo "❌ Found unreplaced placeholders in generated pages. Deploy cancelled."
    grep -rl "{{GA_ID}}\|G-XXXXXXXXXX" . --include=*.html --exclude-dir=templates --exclude-dir=node_modules
    exit 1
fi
echo "✓ No placeholders found"

# -----------------------------------------------------------------------------
# Step 3: Dry run. Shows what would be uploaded (>f) and deleted (*deleting).
# --dry-run    : change nothing, only preview
# -a           : archive mode (keeps permissions and timestamps)
# -v           : verbose output
# -z           : compress data during transfer
# --delete     : remove server files that no longer exist locally
#                (protected files are listed in .rsync-exclude)
# --itemize-changes : show a code for each file explaining the change
# --exclude-from   : skip everything listed in .rsync-exclude
# -------------------------------------------------------------------------
echo ""
echo "🔍 Previewing upload (dry run, nothing is changed yet)..."
echo "-------------------------------------------------------------"
rsync -avz --dry-run --delete --itemize-changes \
    --exclude-from="$EXCLUDE_FILE" \
    ./ "$REMOTE_HOST:$REMOTE_DIR"
echo "-------------------------------------------------------------"
echo "Lines starting with '>f' will be uploaded or updated."
echo "Lines starting with '*deleting' will be REMOVED from the server."
echo ""

# -----------------------------------------------------------------------------
# Step 4: Ask for confirmation before making real changes.
# Anything other than "y" cancels the deploy.
# -----------------------------------------------------------------------------
read -p "Deploy these changes to flatbushbrewery.com? (y/N) " answer
if [[ "$answer" != "y" && "$answer" != "Y" ]]; then
    echo "Deploy cancelled. Nothing was uploaded."
    exit 0
fi

# -----------------------------------------------------------------------------
# Step 5: Real upload. Same options as the dry run, minus --dry-run.
# --progress   : show transfer progress for each file
# -----------------------------------------------------------------------------
echo ""
echo "🚀 Uploading to flatbushbrewery.com..."
rsync -avz --delete --progress \
    --exclude-from="$EXCLUDE_FILE" \
    ./ "$REMOTE_HOST:$REMOTE_DIR"

# -----------------------------------------------------------------------------
# Done
# -----------------------------------------------------------------------------
echo ""
echo "✅ Deploy complete!"
echo "Check the live site: https://flatbushbrewery.com"
