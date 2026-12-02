<#
.SYNOPSIS
  Publish this bundle as a GitHub-hosted DSH plugin market index (format 1).

.DESCRIPTION
  The repository is both the plugin package and its market index:

    <repo>/package.json, index.js, client.js, locale/, docs/, icon.svg   <- the bundle
    <repo>/index.json                                                    <- the market index

  A release is two commits on purpose. The first carries the package content;
  the second only generates index.json, pinning the first commit's SHA as the
  install source. Because index.json is not part of the package's `files`, the
  package a user installs from that commit is byte-identical to the release.

  Nothing is pushed unless -Push is given. The first push needs a GitHub
  credential, so Git Credential Manager opens its sign-in prompt.

.PARAMETER User
  GitHub account (or organisation) that owns the repository.

.PARAMETER Repo
  Repository name. Defaults to dsh-session-question-navigator.

.PARAMETER Push
  Push main and the version tag to origin after committing.

.PARAMETER TokenFile
  File holding a GitHub token. When given, the push authenticates with a
  per-command Authorization header instead of Git Credential Manager, and the
  token is never written to .git/config.

.PARAMETER Remote
  Remote URL to use instead of https://github.com/<User>/<Repo>.git.

.EXAMPLE
  ./publish.ps1 -User your-name

.EXAMPLE
  ./publish.ps1 -User your-name -Push -TokenFile ..\token.txt
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)][string]$User,
  [string]$Repo = 'dsh-session-question-navigator',
  [switch]$Push,
  [string]$TokenFile = '',
  [string]$Remote = ''
)

$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot

# .NET file APIs do not follow PowerShell's location, so every write is absolute.
function Write-Utf8([string]$path, [string]$text) {
  [System.IO.File]::WriteAllText((Join-Path $PSScriptRoot $path), $text, [System.Text.UTF8Encoding]::new($false))
}

function Invoke-Git([string[]]$arguments, [switch]$AllowFailure) {
  $output = & git @arguments 2>&1
  if ($LASTEXITCODE -ne 0 -and -not $AllowFailure) {
    throw "git $($arguments -join ' ') failed:`n$($output -join "`n")"
  }
  return ($output | Out-String).Trim()
}

if (-not (Test-Path -LiteralPath (Join-Path $PSScriptRoot 'package.json'))) {
  throw "no package.json in $PSScriptRoot; run this script from the bundle directory"
}
if (-not (Test-Path -LiteralPath (Join-Path $PSScriptRoot '.git'))) {
  Invoke-Git @('init', '-b', 'main') | Out-Null
  Write-Host 'initialised a git repository on branch main'
}

$package = Get-Content -LiteralPath 'package.json' -Raw | ConvertFrom-Json
$version = [string]$package.version
$installUrl = if ($Remote -ne '') { $Remote } else { "https://github.com/$User/$Repo.git" }
$repoUrl = "https://github.com/$User/$Repo"
$indexUrl = "https://raw.githubusercontent.com/$User/$Repo/main/index.json"

# ---- 1. Localised install instructions in the README -------------------------
if (Test-Path -LiteralPath (Join-Path $PSScriptRoot 'README.md')) {
  $readme = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'README.md') -Raw
  if ($readme.Contains('__GITHUB_USER__') -or $readme.Contains('__GITHUB_REPO__')) {
    Write-Utf8 'README.md' $readme.Replace('__GITHUB_USER__', $User).Replace('__GITHUB_REPO__', $Repo)
    Write-Host 'wrote the install URL into README.md'
  }
}

# ---- 2. Commit the package content (everything except the generated index) ----
Invoke-Git @('add', '--', '.', ':!index.json') | Out-Null
$pending = Invoke-Git @('status', '--porcelain')
if ($pending -ne '') {
  Invoke-Git @('commit', '-m', "release v$version") | Out-Null
  Write-Host "committed the package as v$version"
} else {
  Write-Host 'package content already committed; reusing HEAD'
}
$packageCommit = Invoke-Git @('rev-parse', 'HEAD')

# ---- 3. Generate index.json pinned to that exact commit ----------------------
$timestamp = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
$index = [ordered]@{
  format      = 1
  title       = [ordered]@{ en = 'My DSH plugins'; zh = '我的 DSH 插件' }
  description = [ordered]@{ en = 'Community DSH bundles'; zh = '社区 DSH 插件' }
  metadata    = [ordered]@{
    categories = [ordered]@{
      productivity = [ordered]@{ title = [ordered]@{ en = 'Productivity'; zh = '效率' } }
    }
    labels     = [ordered]@{
      community = [ordered]@{ title = [ordered]@{ en = 'Community'; zh = '社区' } }
    }
    sortKeys   = [ordered]@{}
  }
  plugins     = @(
    [ordered]@{
      name        = [string]$package.name
      title       = [ordered]@{ en = 'Session question navigator'; zh = '会话提问导航' }
      description = [ordered]@{
        en = [string]$package.description
        zh = '会话标题栏里的提问列表：按日期分组，可搜索、用日历按日过滤、正序/倒序排列，点击跳转到对话中的位置。'
      }
      icon        = './icon.svg'
      author      = $User
      homepage    = $repoUrl
      repository  = [ordered]@{ url = $repoUrl }
      metadata    = [ordered]@{
        category = 'productivity'
        keywords = @('dsh-plugin', 'questions', 'navigation', 'session')
        labels   = @('community')
      }
      versions    = @(
        [ordered]@{
          version          = $version
          publishTimestamp = $timestamp
          source           = [ordered]@{
            type   = 'git'
            url    = $installUrl
            commit = $packageCommit
          }
          engines          = [ordered]@{ dsh = '>=0.2.2-0 <0.3.0' }
        }
      )
    }
  )
}
Write-Utf8 'index.json' ($index | ConvertTo-Json -Depth 12)
Write-Host "index.json pins commit $packageCommit"

Invoke-Git @('add', '--', 'index.json') | Out-Null
Invoke-Git @('commit', '-m', "index: publish v$version from $($packageCommit.Substring(0, 12))") | Out-Null

# ---- 4. Tag the release ------------------------------------------------------
Invoke-Git @('tag', '-f', '-a', "v$version", '-m', "v$version") | Out-Null
Write-Host "tagged v$version"

# ---- 5. Push -----------------------------------------------------------------
if ($Push) {
  $current = Invoke-Git @('remote', 'get-url', 'origin') -AllowFailure
  if ($LASTEXITCODE -ne 0 -or $current -eq '') {
    Invoke-Git @('remote', 'add', 'origin', $installUrl) | Out-Null
  } elseif ($current -ne $installUrl) {
    Invoke-Git @('remote', 'set-url', 'origin', $installUrl) | Out-Null
  }
  Write-Host "pushing to $installUrl ..."
  $gitPrefix = @()
  if ($TokenFile -ne '') {
    if (-not (Test-Path -LiteralPath $TokenFile)) { throw "token file not found: $TokenFile" }
    $token = (Get-Content -LiteralPath $TokenFile -Raw).Trim()
    $basic = [Convert]::ToBase64String([System.Text.Encoding]::ASCII.GetBytes("x-access-token:$token"))
    # The header lives in this argument list only, never in .git/config.
    $gitPrefix = @('-c', "http.extraheader=AUTHORIZATION: basic $basic")
  }
  & git @gitPrefix push -u origin main
  $mainFailed = $LASTEXITCODE -ne 0
  if (-not $mainFailed) {
    # Re-tagging an existing version is not a fast-forward, so the tag is forced.
    & git @gitPrefix push -f origin "refs/tags/v$version"
  }
  if ($mainFailed -or $LASTEXITCODE -ne 0) {
    Write-Host ''
    Write-Host "push failed. If the repository does not exist yet, create it first:" -ForegroundColor Yellow
    Write-Host "  https://github.com/new?name=$Repo" -ForegroundColor Yellow
    Write-Host 'then run this script again with the same arguments.' -ForegroundColor Yellow
    exit 1
  }
}

Write-Host ''
Write-Host 'done' -ForegroundColor Green
Write-Host "  package commit : $packageCommit"
Write-Host "  install spec   : git+$installUrl#$packageCommit"
Write-Host "  index URL      : $indexUrl"
Write-Host ''
Write-Host 'Add the index URL in DSH: Plugins -> Discover -> Index sources -> Add'