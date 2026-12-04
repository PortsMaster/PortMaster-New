#!/bin/bash

# Parameters
BRANCH="$1"
LOCAL_PATH="$2"
shift 2
CHECKOUT_PATHS=("$@")

# Repo Tools
CHECKOUT_PATHS=("tools/" "releases/" "SOURCE_SETUP.txt" "README.md" "CONTRIBUTING.md" "AGENTS.md" ".gitignore" "${CHECKOUT_PATHS[@]}")

# Git repo: your own fork, e.g. PM_REPO=git@github.com:yourname/PortMaster-New.git
REPO="$PM_REPO"

# Ensure a repo, a branch, a local dir and at least one checkout path
if [ -z "$REPO" ] || [ -z "$BRANCH" ] || [ -z "$LOCAL_PATH" ] || [ ${#CHECKOUT_PATHS[@]} -eq 0 ]; then
    echo "Usage: PM_REPO=<your fork's git URL> $0 <branch-name> <local-dir> <paths...>"
    exit 1
fi

# Clone with partial checkout
git clone --filter=blob:none --no-checkout "$REPO" "$LOCAL_PATH"
cd "$LOCAL_PATH"

# Enable sparse checkout WITHOUT cone mode for better file handling
git sparse-checkout init

# Set branch if it exists remotely
if git ls-remote --heads origin "$BRANCH" | grep -q "$BRANCH"; then
    git checkout "$BRANCH"
else
    # Create new branch locally
    git checkout -b "$BRANCH"
fi

# Create any missing folder structure locally
for path in "${CHECKOUT_PATHS[@]}"; do
    # Remove leading slash if present to avoid double slashes
    clean_path="${path#/}"

    # If it's a directory, ensure it ends with a slash
    if [[ "$clean_path" == */ ]]; then
        mkdir -p "$clean_path"
    else
        mkdir -p "$(dirname "$clean_path")"
    fi
done

# Write sparse-checkout patterns directly to the file
{
    for path in "${CHECKOUT_PATHS[@]}"; do
        # Remove leading slash if present to avoid double slashes
        clean_path="${path#/}"

        # Anchor the pattern to the repository root with a leading slash
        echo "/$clean_path"
    done
} > .git/info/sparse-checkout

# Checkout files
git checkout

echo "Sparse checkout complete for branch '$BRANCH' in directory '$LOCAL_PATH'"
