$ProgressPreference = 'SilentlyContinue'
$vals = @{}
Get-Content "d:\Bharat-Dev\MyWorkspace\Voice-Chatbot\backend\.env" | ForEach-Object {
  if ($_ -match '^\s*(TWILIO_ACCOUNT_SID|TWILIO_AUTH_TOKEN)\s*=(.*)$') { $vals[$Matches[1]] = $Matches[2].Trim() }
}
$sid = $vals["TWILIO_ACCOUNT_SID"]; $tok = $vals["TWILIO_AUTH_TOKEN"]
Write-Output ("SID length=" + $sid.Length + " starts AC=" + $sid.StartsWith("AC") + " | token length=" + $tok.Length)
$auth = "Basic " + [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes("${sid}:${tok}"))
$h = @{ Authorization = $auth }
$base = "https://api.twilio.com/2010-04-01/Accounts/$sid"

function Get-Tw($url) {
  try { return Invoke-RestMethod $url -Headers $h }
  catch {
    $msg = $_.ErrorDetails.Message
    Write-Output ("  ERROR " + $_.Exception.Response.StatusCode.value__ + ": " + $msg)
    return $null
  }
}

Write-Output "--- Account ---"
$acc = Get-Tw "$base.json"
if ($acc) { Write-Output ("  name=" + $acc.friendly_name + " status=" + $acc.status + " type=" + $acc.type) }

Write-Output "--- Numbers you already own ---"
$own = Get-Tw "$base/IncomingPhoneNumbers.json"
if ($own) {
  if ($own.incoming_phone_numbers.Count -eq 0) { Write-Output "  none" }
  $own.incoming_phone_numbers | ForEach-Object { Write-Output ("  " + $_.phone_number + " voice=" + $_.capabilities.voice) }
}

Write-Output "--- Verified caller IDs ---"
$ver = Get-Tw "$base/OutgoingCallerIds.json"
if ($ver) { $ver.outgoing_caller_ids | ForEach-Object { $p = $_.phone_number; Write-Output ("  " + $p.Substring(0, [Math]::Min(5,$p.Length)) + "*****" + $p.Substring([Math]::Max(0,$p.Length-2))) } }

foreach ($q in @("US/Local", "US/TollFree", "CA/Local", "GB/Local")) {
  Write-Output "--- Available $q (voice) ---"
  $r = Get-Tw "$base/AvailablePhoneNumbers/$q.json?VoiceEnabled=true&PageSize=3"
  if ($r) {
    if ($r.available_phone_numbers.Count -eq 0) { Write-Output "  none" }
    $r.available_phone_numbers | ForEach-Object { Write-Output ("  " + $_.phone_number + " " + $_.locality + " " + $_.region) }
  }
}
