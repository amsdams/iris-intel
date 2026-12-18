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
  local attempt uploaded path digest actual missing
  for attempt in {1..6}; do
    uploaded=$(gh api --paginate --slurp "$repo/releases/$id/assets?per_page=100" |
      jq -r '.[][] | select(.state == "uploaded") | [.name, .digest] | @tsv')
    missing=()
    for path in "${files[@]}"; do
      digest=$(sha256sum "$path")
      digest=${digest%% *}
      actual=$(awk -F '\t' -v name="${path##*/}" '$1 == name {print $2}' <<< "$uploaded")
      if [[ -z "$actual" ]]; then
        missing+=("${path##*/}")
      elif [[ "$actual" != "sha256:$digest" ]]; then
        echo "::error::Release $id has a different digest for ${path##*/}."
        return 1
      fi
    done
    if [[ "${#missing[@]}" -eq 0 ]]; then
      return 0
    fi
    if [[ "$attempt" -lt 6 ]]; then sleep 5; fi
  done
  echo "::error::Release $id is missing published digests for: ${missing[*]}."
  return 1
}

snapshot=$(find_snapshot)
created=false
if [[ "$snapshot" == '{}' ]]; then
  # The create response has the ID even when the release list has not caught up.
  snapshot=$(gh api --method POST "$repo/releases" -f tag_name="$tag" -f target_commitish="$GITHUB_SHA" \
    -f name="$RELEASE_TITLE" -f body="$RELEASE_NOTES" -F draft=true -F prerelease=true -f make_latest=false)
  created=true
fi

if ! id=$(jq -er --arg tag "$tag" --arg sha "$GITHUB_SHA" \
  'select(.tag_name == $tag and .target_commitish == $sha) | .id | select(type == "number" and . > 0)' <<< "$snapshot"); then
  echo "::error::GitHub release does not match $tag at $GITHUB_SHA."
  exit 1
fi
if [[ $(jq -r '.draft' <<< "$snapshot") == true ]]; then
  if [[ "$created" == true ]]; then
    upload_url="https://uploads.github.com/$repo/releases/$id/assets"
    for path in "${files[@]}"; do
      case "$path" in
        *.apk) content_type=application/vnd.android.package-archive ;;
        *.xpi) content_type=application/x-xpinstall ;;
        *.zip) content_type=application/zip ;;
        *) content_type=application/octet-stream ;;
      esac
      printf 'Authorization: Bearer %s\n' "$GH_TOKEN" |
        curl --silent --show-error --fail --max-time 120 --header @- \
          --header "Content-Type: $content_type" --data-binary "@$path" \
          --url-query "name=${path##*/}" "$upload_url" > /dev/null || {
            echo "::error::Could not upload ${path##*/} to draft $id."
            exit 1
          }
    done
  else
    gh release upload "$tag" --repo "$GITHUB_REPOSITORY" --clobber "${files[@]}"
  fi
  verify_assets
  gh api --method PATCH "$repo/releases/$id" -F draft=false -f make_latest=false --silent
else
  # Published snapshots stay fixed. Resume a failed promotion with the original bytes.
  patterns=()
  for path in "${files[@]}"; do patterns+=(--pattern "${path##*/}"); done
  gh release download "$tag" --repo "$GITHUB_REPOSITORY" --dir out --clobber "${patterns[@]}"
fi

for attempt in {1..6}; do
  resolved=$(gh api "$repo/git/matching-refs/tags/$tag" \
    --jq "first(.[] | select(.ref == \"refs/tags/$tag\") | .object.sha) // empty")
  if [[ -n "$resolved" ]]; then break; fi
  if [[ "$attempt" -lt 6 ]]; then sleep 5; fi
done
if [[ "$resolved" != "$GITHUB_SHA" ]]; then
  echo "::error::Release tag $tag does not resolve to $GITHUB_SHA."
  exit 1
fi
verify_assets
gh api "$repo/releases/$id" --jq .body > "$notes"
printf '\n[Verified build downloads](https://github.com/%s/releases/tag/%s)\n' "$GITHUB_REPOSITORY" "$tag" >> "$notes"
