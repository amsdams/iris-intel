#!/usr/bin/env bash
set -euo pipefail

tag="iris-build-$GITHUB_SHA"
repo="repos/$GITHUB_REPOSITORY"
notes="$RUNNER_TEMP/iris-release-notes.md"
files=()
while IFS= read -r path; do files+=("$path"); done <<< "$RELEASE_FILES"

find_snapshot() {
  gh api --paginate --slurp "$repo/releases?per_page=100" |
    jq -ce --arg tag "$tag" '[.[][] | select(.tag_name == $tag)] |
      if length > 1 then error("Multiple releases share the build tag") else first // {} end'
}

verify_assets() {
  local uploaded path digest
  uploaded=$(gh api --paginate --slurp "$repo/releases/$id/assets?per_page=100" |
    jq -r '.[][] | select(.state == "uploaded") | [.name, .digest] | @tsv')
  for path in "${files[@]}"; do
    digest=$(sha256sum "$path")
    digest=${digest%% *}
    if ! grep -Fxq "${path##*/}"$'\t'"sha256:$digest" <<< "$uploaded"; then
      echo "::error::Staged digest is missing or differs for ${path##*/}."
      return 1
    fi
  done
}

snapshot=$(find_snapshot)
if [[ "$snapshot" == '{}' ]]; then
  printf '%s\n' "$RELEASE_NOTES" > "$notes"
  gh release create "$tag" --repo "$GITHUB_REPOSITORY" --draft --prerelease --latest=false --target "$GITHUB_SHA" \
    --title "$RELEASE_TITLE" --notes-file "$notes"
  snapshot=$(find_snapshot)
fi

id=$(jq -er --arg sha "$GITHUB_SHA" 'select(.target_commitish == $sha) | .id' <<< "$snapshot")
if [[ $(jq -r '.draft' <<< "$snapshot") == true ]]; then
  gh release upload "$tag" --repo "$GITHUB_REPOSITORY" --clobber "${files[@]}"
  verify_assets
  gh api --method PATCH "$repo/releases/$id" -F draft=false -f make_latest=false --silent
else
  # Published snapshots stay fixed. Resume a failed promotion with the original bytes.
  patterns=()
  for path in "${files[@]}"; do patterns+=(--pattern "${path##*/}"); done
  gh release download "$tag" --repo "$GITHUB_REPOSITORY" --dir out --clobber "${patterns[@]}"
fi

resolved=$(gh api "$repo/git/ref/tags/$tag" --jq .object.sha)
test "$resolved" = "$GITHUB_SHA"
verify_assets
gh api "$repo/releases/$id" --jq .body > "$notes"
printf '\n[Verified build downloads](https://github.com/%s/releases/tag/%s)\n' "$GITHUB_REPOSITORY" "$tag" >> "$notes"
