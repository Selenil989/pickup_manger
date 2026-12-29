# 사이트의 '재화 읽기' 버튼이 읽기 프로그램을 켤 수 있게 game-currency: 주소를 이 사용자에게만 등록한다.
# 되돌리기: install.ps1 -Remove
param([switch]$Remove)
$ErrorActionPreference = 'Stop'
$key = 'HKCU:\Software\Classes\game-currency'
if ($Remove) {
    if (Test-Path $key) { Remove-Item $key -Recurse }
    Write-Host '등록을 지웠습니다.'
    exit
}
$python = (Get-Command python).Source
& $python -c 'import cv2, numpy, PIL'
if ($LASTEXITCODE) {
    Write-Host '필요한 것을 설치합니다 (opencv, numpy, pillow)...'
    & $python -m pip install opencv-python-headless numpy pillow
    & $python -c 'import cv2, numpy, PIL'
    if ($LASTEXITCODE) { throw '설치하지 못했습니다. 위 내용을 확인하세요.' }
}
$pythonw = Join-Path (Split-Path $python) 'pythonw.exe'
New-Item "$key\shell\open\command" -Force | Out-Null
Set-ItemProperty $key '(default)' 'URL:game-currency'
Set-ItemProperty $key 'URL Protocol' ''
# 주소에 붙어 온 내용(%1)은 넘기지 않는다 - 다른 사이트가 명령을 끼워 넣지 못한다
Set-ItemProperty "$key\shell\open\command" '(default)' ('"{0}" "{1}"' -f $pythonw, (Join-Path $PSScriptRoot 'reader.py'))
Write-Host '등록했습니다. 이제 사이트의 재화 읽기 버튼을 누르면 됩니다.'
