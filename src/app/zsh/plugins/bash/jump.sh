#!/usr/bin/env bash
# ============================================================
# ninesh jump — autojump-style directory navigation (bash)
# ============================================================

# Record a directory change in the background, but only when it actually changed:
# PROMPT_COMMAND runs before every prompt, so an unconditional fork started a node
# process (80-150ms) on every Enter press.
_jump_prompt() {
  [[ -n "${_JUMP_LAST_PWD:-}" && "$PWD" == "$_JUMP_LAST_PWD" ]] && return
  _JUMP_LAST_PWD="$PWD"
  (ninesh jump --add "$PWD" &>/dev/null &)
}

# Jump to a frequently visited directory
j() {
  if [[ $# -eq 0 ]]; then
    ninesh jump --stat
    return
  fi

  local dir
  # `ninesh jump` exits non-zero when nothing matches and prints the reason on
  # stderr; capturing stdout only means the shell never echoes that twice.
  if ! dir=$(ninesh jump "$@"); then
    return 1
  fi

  if [[ -n "$dir" && -d "$dir" ]]; then
    cd "$dir"
  elif [[ -n "$dir" ]]; then
    echo "$dir"
  fi
}

# Show top directories
jd() {
  ninesh jump --stat --top "${1:-10}"
}

# Purge dead entries
jp() {
  ninesh jump --purge
}

# Avoid duplicate PROMPT_COMMAND registration
if [[ -z "${_JUMP_HOOKED:-}" ]]; then
  PROMPT_COMMAND="_jump_prompt;${PROMPT_COMMAND}"
  export _JUMP_HOOKED=1
fi
