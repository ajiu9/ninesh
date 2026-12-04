# ============================================================
# ninesh - PowerShell integration (PowerShell 5.1 and 7+)
# ============================================================
# Sourced from $PROFILE by `ninesh init --pwsh`.
#
# This file must stay ASCII-only: Windows PowerShell 5.1 decodes .ps1 files as
# UTF-8 only when they start with a BOM, otherwise it falls back to the ANSI
# code page and non-ASCII characters come out garbled.

# --- ninesh shortcuts ---------------------------------------
# `ni` is deliberately NOT defined: PowerShell already ships `ni` as the
# built-in alias for New-Item, and aliases take precedence over functions, so
# the definition would be silently shadowed.
function global:n { & ninesh @args }
function global:na { & ninesh add @args }
function global:no { & ninesh obsidian @args }

# --- jump ----------------------------------------------------
# Record a directory change in a hidden background process, so node startup
# never adds latency to the prompt.
function global:__nineshRecord([string] $Directory) {
    $params = @{
        FilePath     = 'ninesh'
        ArgumentList = @('jump', '--add', $Directory)
        ErrorAction  = 'SilentlyContinue'
    }

    if ($env:OS -eq 'Windows_NT') {
        # npm installs ninesh.cmd on Windows; Start-Process goes through
        # ShellExecute, which resolves the .cmd and honours -WindowStyle
        $params['FilePath'] = 'ninesh.cmd'
        $params['WindowStyle'] = 'Hidden'
    }

    try { Start-Process @params | Out-Null } catch { }
}

function global:j {
    if ($args.Count -eq 0) {
        & ninesh jump --stat
        return
    }

    $target = & ninesh jump @args
    if ($LASTEXITCODE -ne 0) { return }

    # ninesh prints the match as the last stdout line
    $target = $target | Select-Object -Last 1
    if (-not $target) { return }

    $target = ([string] $target).Trim()
    if (Test-Path -LiteralPath $target -PathType Container) {
        Set-Location -LiteralPath $target
    }
    else {
        Write-Output $target
    }
}

function global:jd {
    $top = if ($args.Count -gt 0) { $args[0] } else { 10 }
    & ninesh jump --stat --top $top
}

function global:jp {
    & ninesh jump --purge
}

# --- record every directory change --------------------------
# Wrap the existing prompt once, remembering it so the user keeps their theme.
if (-not $global:__nineshPromptWrapped) {
    $global:__nineshLastDir = $null
    $global:__nineshOriginalPrompt = $function:prompt

    function global:prompt {
        try {
            $here = $ExecutionContext.SessionState.Path.CurrentLocation.Path
            if ($here -and $here -ne $global:__nineshLastDir) {
                $global:__nineshLastDir = $here
                __nineshRecord $here
            }
        }
        catch { }

        if ($global:__nineshOriginalPrompt) {
            & $global:__nineshOriginalPrompt
        }
    }

    $global:__nineshPromptWrapped = $true
}
