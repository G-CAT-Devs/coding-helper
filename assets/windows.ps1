$ErrorActionPreference = 'Stop'
$op = $env:GCAT_OPERATION
$arg = $env:GCAT_INPUT | ConvertFrom-Json
$pathKey = 'HKCU:\Environment'
$fontKey = 'HKCU:\Software\Microsoft\Windows NT\CurrentVersion\Fonts'
$label = 'DejaVu Sans Mono (TrueType)'
$font = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'Microsoft\Windows\Fonts\GCAT-DejaVuSansMono.ttf'
function Get-UserPath {
  (Get-Item $pathKey).GetValue('Path', '', [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)
}
function Get-LayoutState {
  $items = Get-WinUserLanguageList
  $summary = @($items | ForEach-Object { $_.LanguageTag + ':' + ($_.InputMethodTips -join ',') })
  [pscustomobject]@{signature=($summary -join '|'); present=[bool](($summary -join '|') -match ':(00000429|00050429)'); fa=[bool]($items.LanguageTag -contains 'fa-IR' -or $items.LanguageTag -contains 'fa')}
}
function Get-FontEntry {
  if (Test-Path $fontKey) { (Get-Item $fontKey).GetValue($label) }
}
function Get-ConsolePair {
  "$([NativeFa]::GetConsoleCP()),$([NativeFa]::GetConsoleOutputCP())"
}
function Get-FontSupport {
  Add-Type -AssemblyName PresentationCore
  foreach ($name in @($arg.faces)) {
    $face = New-Object Windows.Media.Typeface($name)
    $glyph = $null
    if ($face.TryGetGlyphTypeface([ref]$glyph) -and $glyph.FamilyNames.Values -contains $name) {
      $ok = $true
      foreach ($code in $arg.codes) {
        if (!$glyph.CharacterToGlyphMap.ContainsKey([int]$code)) { $ok = $false; break }
      }
      if ($ok) { return $name }
    }
  }
}
if ($op -ne 'keyboard') {
  Add-Type -TypeDefinition @"
using System.Runtime.InteropServices;
public static class NativeFa {
 [DllImport("kernel32")] public static extern System.IntPtr GetConsoleWindow();
 [DllImport("kernel32")] public static extern int GetConsoleCP();
 [DllImport("kernel32")] public static extern int GetConsoleOutputCP();
 [DllImport("kernel32")] public static extern bool SetConsoleCP(int n);
 [DllImport("kernel32")] public static extern bool SetConsoleOutputCP(int n);
 [DllImport("gdi32", CharSet=CharSet.Unicode)] public static extern int AddFontResource(string file);
 [DllImport("gdi32", CharSet=CharSet.Unicode)] public static extern bool RemoveFontResource(string file);
 [DllImport("user32",CharSet=CharSet.Unicode)] public static extern System.IntPtr SendMessageTimeout(System.IntPtr h,int msg,System.IntPtr w,string l,int flags,int ms,out System.IntPtr result);
}
"@
}
$result = @{}
switch ($op) {
  'probe' {
    $result.cp = Get-ConsolePair
    $result.console = [NativeFa]::GetConsoleWindow().ToString()
    if ($env:WT_SESSION) {
      try {
        $versions = @(Get-Process -Name WindowsTerminal -ErrorAction Stop | ForEach-Object { [version]$_.FileVersionInfo.ProductVersion })
        $result.wtFallback = ($versions.Count -gt 0 -and @($versions | Where-Object { $_ -lt [version]'1.21' }).Count -eq 0)
      } catch { $result.wtFallback = $false }
    }
    try { $result.keyboard = Get-LayoutState } catch {}
    try {
      $result.support = Get-FontSupport
      $result.font = [bool]([Windows.Media.Fonts]::SystemFontFamilies.Source -contains 'DejaVu Sans Mono')
      $result.blocked = [bool]((Get-FontEntry) -or (Test-Path -LiteralPath $font))
    } catch {}
  }
  'utf8' {
    if ((Get-ConsolePair) -ne $arg.before) { throw 'console changed' }
    $pair = $arg.after.Split(',')
    if (![NativeFa]::SetConsoleCP([int]$pair[0]) -or ![NativeFa]::SetConsoleOutputCP([int]$pair[1])) {
      [void][NativeFa]::SetConsoleCP([int]$arg.before.Split(',')[0])
      throw 'encoding failed'
    }
    if ((Get-ConsolePair) -ne $arg.after) { throw 'verify console' }
  }
  'keyboard' {
    $list = Get-WinUserLanguageList
    if ((Get-LayoutState).signature -ne $arg.before) { throw 'layout changed' }
    $fa = $list | Where-Object { $_.LanguageTag -in 'fa-IR','fa' } | Select-Object -First 1
    if ($arg.undo) {
      if ($arg.added) { [void]$list.Remove($fa) }
      else { [void]$fa.InputMethodTips.Remove('0429:00050429') }
    } else {
      if (!$fa) {
        $fa = (New-WinUserLanguageList 'fa-IR')[0]
        $fa.InputMethodTips.Clear()
        $list.Add($fa)
      }
      $fa.InputMethodTips.Add('0429:00050429')
    }
    Set-WinUserLanguageList -LanguageList $list -Force
    $result.state = Get-LayoutState
  }
  'font' {
    if ($arg.undo) {
      if ((Get-FontEntry) -ne $font -or (Get-FileHash -LiteralPath $font).Hash -ne $arg.hash) { throw 'changed font' }
      [void][NativeFa]::RemoveFontResource($font)
      Remove-ItemProperty -LiteralPath $fontKey -Name $label
      Remove-Item -LiteralPath $font
    } else {
      if ((Get-FontEntry) -or (Test-Path -LiteralPath $font)) { throw 'existing font' }
      [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($font))
      [IO.File]::Copy($env:GCAT_FONT,$font,$false)
      try {
        if ((Get-FileHash -LiteralPath $font).Hash -ne $arg.hash) { throw 'checksum' }
        if (!(Test-Path $fontKey)) { [void](New-Item -Path $fontKey) }
        [void](New-ItemProperty -LiteralPath $fontKey -Name $label -Value $font -PropertyType String)
        if ([NativeFa]::AddFontResource($font) -lt 1) { throw 'font load' }
      } catch {
        if ((Get-FontEntry) -eq $font) { Remove-ItemProperty -LiteralPath $fontKey -Name $label }
        Remove-Item -LiteralPath $font
        throw
      }
    }
    $ptr=[IntPtr]::Zero
    [void][NativeFa]::SendMessageTimeout(65535,29,0,$null,2,500,[ref]$ptr)
  }
  'path' {
    $old = [string](Get-UserPath)
    $parts = @($old.Split(';'))
    $dir = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'G-CAT\OpenCode'
    if ($arg.undo) {
      if ($parts[-1] -ne $dir) { throw 'path changed' }
      $new = $old.Substring(0,[Math]::Max(0,$old.Length-$dir.Length-1))
      if ($arg.absent -and !$new) { Remove-ItemProperty $pathKey -Name Path }
      else { Set-ItemProperty $pathKey -Name Path -Value $new }
    } else {
      if ($parts -contains $dir) { throw 'already present' }
      $result.absent = (Get-Item $pathKey).GetValueNames() -notcontains 'Path'
      $new = if ($old) { "$old;$dir" } else { $dir }
      if ($result.absent) { [void](New-ItemProperty $pathKey -Name Path -Value $new -PropertyType ExpandString) }
      else { Set-ItemProperty $pathKey -Name Path -Value $new }
    }
    $ptr=[IntPtr]::Zero
    [void][NativeFa]::SendMessageTimeout(65535,26,0,'Environment',2,500,[ref]$ptr)
  }
  default {throw 'unknown operation'}
}
[Console]::Write([Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes(($result | ConvertTo-Json -Compress -Depth 5))))
