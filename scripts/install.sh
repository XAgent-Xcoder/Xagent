#!/usr/bin/env bash
# Retired upstream bootstrap. Never download packages or consume caller tokens.
printf '%s\n' \
  'This legacy installer has been retired. No changes were made.' \
  'In DSH plugin management, install https://github.com/XAgent-Xcoder/Xagent.git and restart DSH.' \
  'For a pinned version, see https://github.com/XAgent-Xcoder/Xagent/blob/main/docs/plugin-release.md' >&2
exit 1
