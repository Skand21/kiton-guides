param([Parameter(Mandatory=$true)][string]$Manifest)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$guideSpeech = New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
  $guideSpeech.SelectVoice('Microsoft Irina Desktop')
  $guideSpeech.Rate = 0
  $guideSpeech.Volume = 90
  $guideItems = Get-Content -LiteralPath $Manifest -Raw -Encoding UTF8 | ConvertFrom-Json
  foreach ($guideItem in $guideItems) {
    $guideSpeech.SetOutputToWaveFile([string]$guideItem.path)
    $guideSpeech.Speak([string]$guideItem.text)
    $guideSpeech.SetOutputToNull()
  }
} finally { $guideSpeech.Dispose() }
