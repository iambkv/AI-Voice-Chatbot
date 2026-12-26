# Buys one US local voice number on your Twilio account and saves it to backend/.env.
# Asks for confirmation before buying. Uses trial credit (about $1.15 per month).
$ProgressPreference = 'SilentlyContinue'
$envFile = "d:\Bharat-Dev\MyWorkspace\Voice-Chatbot\backend\.env"

$vals = @{}
Get-Content $envFile | ForEach-Object {
  if ($_ -match '^\s*(TWILIO_ACCOUNT_SID|TWILIO_AUTH_TOKEN)\s*=(.*)$') { $vals[$Matches[1]] = $Matches[2].Trim() }
}
$sid = $vals["TWILIO_ACCOUNT_SID"]; $tok = $vals["TWILIO_AUTH_TOKEN"]
$auth = "Basic " + [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes("${sid}:${tok}"))
$h = @{ Authorization = $auth }
$base = "https://api.twilio.com/2010-04-01/Accounts/$sid"

try {
  $avail = Invoke-RestMethod "$base/AvailablePhoneNumbers/US/Local.json?VoiceEnabled=true&PageSize=1" -Headers $h
} catch {
  Write-Output ("Search failed: " + $_.ErrorDetails.Message); exit 1
}
if ($avail.available_phone_numbers.Count -eq 0) { Write-Output "No US local numbers available right now. Try again later."; exit 1 }

$number = $avail.available_phone_numbers[0].phone_number
$place = $avail.available_phone_numbers[0].locality + " " + $avail.available_phone_numbers[0].region
Write-Output "Found number: $number ($place)"
$answer = Read-Host "Buy this number with your Twilio trial credit? Type y and press Enter"
if ($answer -ne "y") { Write-Output "Cancelled. Nothing was bought."; exit 0 }

try {
  $bought = Invoke-RestMethod -Method Post "$base/IncomingPhoneNumbers.json" -Headers $h -Body @{ PhoneNumber = $number }
} catch {
  Write-Output ("Buy failed: " + $_.ErrorDetails.Message); exit 1
}
Write-Output ("Bought: " + $bought.phone_number)

$lines = Get-Content $envFile
$found = $false
$lines = $lines | ForEach-Object {
  if ($_ -match '^\s*TWILIO_PHONE_NUMBER\s*=') { $found = $true; "TWILIO_PHONE_NUMBER=" + $bought.phone_number } else { $_ }
}
if (-not $found) { $lines += "TWILIO_PHONE_NUMBER=" + $bought.phone_number }
Set-Content -Path $envFile -Value $lines
Write-Output "Saved TWILIO_PHONE_NUMBER in backend/.env"
