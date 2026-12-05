# 주간 자동 갱신(버전 일정 + 캐릭터 카드, 엔필·명조·젠레스·실버팰리스 — 이환·스타레일 제외) — 윈도우 로그인 때 작업 스케줄러가 실행.
# 마지막 성공 후 7일이 안 지났으면 바로 끝남(PC를 하루 여러 번 켜도 주 1회만 실행).
# 수동 실행: powershell -ExecutionPolicy Bypass -File tools\version-sync\run.ps1 -Force
param([switch]$Force)

$ErrorActionPreference = 'Continue'
$repo  = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$dir   = Join-Path $env:LOCALAPPDATA 'PickupManager'
$log   = Join-Path $dir 'version-sync.log'
$stamp = Join-Path $dir 'version-sync-last.txt'
New-Item -ItemType Directory -Force $dir | Out-Null
function Write-Log($m) { Add-Content -Path $log -Value ("[{0:yyyy-MM-dd HH:mm}] {1}" -f (Get-Date), $m) -Encoding UTF8 }

if (-not $Force -and (Test-Path $stamp)) {
  $last = [datetime]::Parse((Get-Content $stamp -Raw).Trim())
  if (((Get-Date) - $last).TotalDays -lt 7) { exit 0 }
}

# 로그인 직후엔 인터넷이 늦게 잡힐 수 있음 → 최대 5분 대기
$online = $false
for ($i = 0; $i -lt 30; $i++) {
  try { Invoke-WebRequest 'https://github.com' -UseBasicParsing -Method Head -TimeoutSec 10 | Out-Null; $online = $true; break } catch { Start-Sleep 10 }
}
if (-not $online) { Write-Log '인터넷 연결 없음 — 다음 로그인 때 다시 시도'; exit 1 }

Set-Location $repo
# deploy.js는 추적 중인 변경을 전부 커밋함 → 작업 중인 변경이 있으면 섞이지 않게 건너뜀
$dirty = git status --porcelain --untracked-files=no
if ($dirty) { Write-Log '저장소에 작업 중인 변경이 있어 건너뜀 — 다음 로그인 때 다시 시도'; exit 1 }
git pull --ff-only 2>&1 | Out-Null

Write-Log '시작'
$OutputEncoding = [System.Text.UTF8Encoding]::new($false)          # 한글 프롬프트를 깨지지 않게 전달
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$prompt = Get-Content (Join-Path $PSScriptRoot 'prompt.md') -Raw -Encoding UTF8
# 허용 범위: 웹 조사, 버전 파일·캐릭터 파일 수정, 카드 이미지 받기(curl)·크기 확인, 새 이미지 git add, 배포. 그 외 도구는 자동 거부
$tools = 'WebSearch', 'WebFetch', 'Read', 'Grep', 'Glob',
  'Edit(data/versions.js)', 'Edit(data/games/**/characters.json)', 'Edit(HISTORY.md)',
  'Bash(curl:*)', 'Bash(node tools/version-sync/imgsize.js:*)', 'Bash(git add assets/images/:*)',
  'Bash(node deploy.js:*)', 'Bash(git diff:*)', 'Bash(git status:*)'
$out = $prompt | claude -p --allowedTools @tools 2>&1
$code = $LASTEXITCODE
Add-Content -Path $log -Value ($out | Out-String) -Encoding UTF8
if ($code -eq 0) { (Get-Date).ToString('o') | Set-Content $stamp; Write-Log '끝' } else { Write-Log "실패(코드 $code) — 다음 로그인 때 다시 시도" }
exit $code
